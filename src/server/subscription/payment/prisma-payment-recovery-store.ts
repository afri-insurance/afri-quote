import "server-only";

import { prisma } from "@/lib/prisma";

import { statusCodeOf, statusIdOf } from "../statuses";
import type { PaymentStatus } from "./payment-rules";
import type { PaymentRecoveryStore } from "./process-payment";

/** The page is given this time to finish a payment before the recovery helps. */
const RECOVERY_DELAY_MS = 2 * 60 * 1000;

/** Reads payments for the recovery job, without a signed-in customer. */
export const prismaPaymentRecoveryStore: PaymentRecoveryStore = {
  async findPaymentById(paymentId) {
    const payment = await prisma.subscriptionPayment.findUnique({
      where: { id: paymentId },
      select: {
        id: true,
        subscriptionId: true,
        status: true,
        amount: true,
        channel: true,
        paymentPhone: true,
        ptn: true,
        reviewReason: true,
        alertedAt: true,
        createdAt: true,
        subscription: { select: { statusId: true } },
      },
    });
    if (!payment) {
      return null;
    }
    const { id, status, subscription, ...details } = payment;
    return {
      ...details,
      paymentId: id,
      // The database only accepts the statuses known by the code.
      status: status as PaymentStatus,
      subscriptionStatus: statusCodeOf(subscription.statusId),
    };
  },

  async markAlerted(paymentId) {
    await prisma.subscriptionPayment.updateMany({
      where: { id: paymentId, alertedAt: null },
      data: { alertedAt: new Date() },
    });
  },
};

/**
 * Payments that still need something, oldest first: a check (PENDING), then
 * an alert to the team (REVIEW, also when the customer's page decided it).
 * Pending payments come first, so that alerts that cannot be sent never
 * keep them waiting.
 */
export async function findOpenSubscriptionPaymentIds(limit: number): Promise<string[]> {
  const createdAt = { lt: new Date(Date.now() - RECOVERY_DELAY_MS) };
  const pending = await prisma.subscriptionPayment.findMany({
    where: {
      status: "PENDING",
      subscription: { statusId: statusIdOf("PAYMENT_PENDING") },
      createdAt,
    },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true },
  });
  const left = limit - pending.length;
  const toAlert =
    left > 0
      ? await prisma.subscriptionPayment.findMany({
          where: { status: "REVIEW", alertedAt: null, createdAt },
          orderBy: { createdAt: "asc" },
          take: left,
          select: { id: true },
        })
      : [];
  return [...pending, ...toAlert].map((payment) => payment.id);
}
