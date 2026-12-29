import "server-only";

import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import { statusCodeOf, statusIdOf } from "../statuses";
import type { NewPayment, PaymentStore } from "./start-payment";
import type { PaymentCheckStore } from "./check-payment";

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

/** Closes a pending payment and moves its subscription, in one transaction. */
async function closePendingPayment(input: {
  paymentId: string;
  subscriptionId: string;
  paymentStatus: "SUCCESS" | "FAILED";
  providerStatus: string | null;
  ptn: string | null;
  subscriptionStatus: "PAID" | "SIGNED";
  reason: string;
}): Promise<boolean> {
  const fromId = statusIdOf("PAYMENT_PENDING");
  const toId = statusIdOf(input.subscriptionStatus);
  try {
    await prisma.$transaction(async (tx) => {
      const closed = await tx.subscriptionPayment.updateMany({
        where: { id: input.paymentId, subscriptionId: input.subscriptionId, status: "PENDING" },
        data: {
          status: input.paymentStatus,
          providerStatus: input.providerStatus,
          completedAt: new Date(),
          ...(input.ptn ? { ptn: input.ptn } : {}),
        },
      });
      if (closed.count !== 1) {
        throw new PaymentConflictError();
      }
      const moved = await tx.subscription.updateMany({
        where: { id: input.subscriptionId, statusId: fromId },
        data: { statusId: toId },
      });
      if (moved.count !== 1) {
        throw new PaymentConflictError();
      }
      await tx.subscriptionStatusHistory.create({
        data: {
          subscriptionId: input.subscriptionId,
          fromStatusId: fromId,
          toStatusId: toId,
          reason: input.reason,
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
}

/** Payment check store backed by the database. */
export const prismaPaymentCheckStore: PaymentCheckStore = {
  async findPaymentCheckState(subscriptionId, userId) {
    // Filtering on userId here is the ownership check.
    const subscription = await prisma.subscription.findFirst({
      where: { id: subscriptionId, userId },
      select: {
        statusId: true,
        payments: {
          where: { status: { in: ["PENDING", "REVIEW"] } },
          select: { id: true, status: true, amount: true, ptn: true, createdAt: true },
          take: 1,
        },
      },
    });
    if (!subscription) {
      return null;
    }
    const open = subscription.payments[0];
    return {
      subscriptionStatus: statusCodeOf(subscription.statusId),
      openPayment: open
        ? {
            paymentId: open.id,
            status: open.status === "REVIEW" ? "REVIEW" : "PENDING",
            amount: open.amount,
            ptn: open.ptn,
            createdAt: open.createdAt,
          }
        : null,
    };
  },

  markPaid({ paymentId, subscriptionId, ptn, providerStatus }) {
    return closePendingPayment({
      paymentId,
      subscriptionId,
      paymentStatus: "SUCCESS",
      providerStatus,
      ptn,
      subscriptionStatus: "PAID",
      reason: "Payment confirmed",
    });
  },

  markFailed({ paymentId, subscriptionId, providerStatus }) {
    return closePendingPayment({
      paymentId,
      subscriptionId,
      paymentStatus: "FAILED",
      providerStatus,
      ptn: null,
      subscriptionStatus: "SIGNED",
      reason: "Payment failed",
    });
  },

  async markForReview({ paymentId, reason, providerStatus }) {
    await prisma.subscriptionPayment.updateMany({
      where: { id: paymentId, status: "PENDING" },
      data: { status: "REVIEW", reviewReason: reason, providerStatus },
    });
  },
};
