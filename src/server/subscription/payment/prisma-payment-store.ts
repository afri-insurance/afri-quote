import "server-only";

import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import { statusCodeOf, statusIdOf } from "../statuses";
import type { NewPayment, PaymentStore } from "./start-payment";

/** Thrown inside a transaction to cancel all its writes. */
class PaymentConflictError extends Error {}

/** True when the database refused a duplicate (e.g. a second open payment). */
function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
  );
}

/** Payment store backed by the database. */
export const prismaPaymentStore: PaymentStore = {
  async findPayableSubscription(subscriptionId, userId) {
    // Filtering on userId here is the ownership check.
    const subscription = await prisma.subscription.findFirst({
      where: { id: subscriptionId, userId },
      select: {
        productId: true,
        premiumAmount: true,
        statusId: true,
        persons: {
          where: { role: "POLICYHOLDER" },
          select: { firstName: true, lastName: true, phone: true },
        },
      },
    });
    if (!subscription) {
      return null;
    }
    const holder = subscription.persons[0];
    return {
      productId: subscription.productId,
      status: statusCodeOf(subscription.statusId),
      premiumAmount: subscription.premiumAmount,
      policyholder:
        holder && holder.phone
          ? { firstName: holder.firstName, lastName: holder.lastName, phone: holder.phone }
          : null,
    };
  },

  async startPayment(payment: NewPayment) {
    const fromId = statusIdOf("SIGNED");
    const toId = statusIdOf("PAYMENT_PENDING");
    try {
      await prisma.$transaction(async (tx) => {
        const moved = await tx.subscription.updateMany({
          where: { id: payment.subscriptionId, userId: payment.userId, statusId: fromId },
          data: { statusId: toId },
        });
        if (moved.count !== 1) {
          throw new PaymentConflictError();
        }
        await tx.subscriptionStatusHistory.create({
          data: {
            subscriptionId: payment.subscriptionId,
            fromStatusId: fromId,
            toStatusId: toId,
            reason: "Payment started",
          },
        });
        await tx.subscriptionPayment.create({
          data: {
            id: payment.paymentId,
            subscriptionId: payment.subscriptionId,
            channel: payment.channel,
            amount: payment.amount,
            paymentPhone: payment.paymentPhone,
          },
        });
      });
      return true;
    } catch (error) {
      if (error instanceof PaymentConflictError || isUniqueViolation(error)) {
        return false;
      }
      throw error;
    }
  },

  async saveProviderReference(paymentId, ptn, providerStatus) {
    await prisma.subscriptionPayment.updateMany({
      where: { id: paymentId, ptn: null },
      data: { ptn, providerStatus: providerStatus.slice(0, 30) },
    });
  },

  async cancelUnsentPayment({ paymentId, subscriptionId, userId }) {
    const fromId = statusIdOf("PAYMENT_PENDING");
    const toId = statusIdOf("SIGNED");
    await prisma.$transaction(async (tx) => {
      const closed = await tx.subscriptionPayment.updateMany({
        where: { id: paymentId, subscriptionId, status: "PENDING" },
        data: { status: "FAILED", providerStatus: "NOT_SENT", completedAt: new Date() },
      });
      if (closed.count !== 1) {
        return;
      }
      const moved = await tx.subscription.updateMany({
        where: { id: subscriptionId, userId, statusId: fromId },
        data: { statusId: toId },
      });
      if (moved.count === 1) {
        await tx.subscriptionStatusHistory.create({
          data: {
            subscriptionId,
            fromStatusId: fromId,
            toStatusId: toId,
            reason: "Payment request not sent",
          },
        });
      }
    });
  },
};