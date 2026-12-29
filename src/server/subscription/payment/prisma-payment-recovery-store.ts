import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import { statusCodeOf, statusIdOf } from "../statuses";
import type { PaymentStatus } from "./payment-rules";
import type { PaymentRecoveryStore } from "./process-payment";

/** The page is given this time to finish a payment before the recovery helps. */
const RECOVERY_DELAY_MS = 2 * 60 * 1000;
/** Longer than the slowest email (see the limits in payment-recovery-service.ts). */
const SEND_TIMEOUT_MS = 90 * 1000;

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
        customerNotifiedAt: true,
        staffNotifiedAt: true,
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

  async sendOnce(paymentId, field, send) {
    await prisma.$transaction(
      async (tx) => {
        // Locks the payment while the email leaves. If someone else is sending,
        // SKIP LOCKED finds nothing. If the server stops, the lock disappears.
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "SubscriptionPayment"
          WHERE "id" = ${paymentId} FOR UPDATE SKIP LOCKED`;
        if (locked.length === 0) {
          return;
        }
        // Read after the lock: the email may just have been sent.
        const unsent = await tx.subscriptionPayment.count({
          where: { id: paymentId, [field]: null },
        });
        if (unsent === 1 && (await send())) {
          await tx.subscriptionPayment.update({
            where: { id: paymentId },
            data: { [field]: new Date() },
            select: { id: true },
          });
        }
      },
      { timeout: SEND_TIMEOUT_MS },
    );
  },
};

/**
 * Payments that still need something, oldest first within each group.
 * The groups are in order of importance, so that alerts or staff emails that
 * cannot be sent never keep a payment or a customer waiting.
 */
export async function findOpenSubscriptionPaymentIds(
  limit: number,
  options: { hasStaffMailbox: boolean },
): Promise<string[]> {
  const paid = { status: "SUCCESS", subscription: { statusId: statusIdOf("PAID") } };
  const groups: Prisma.SubscriptionPaymentWhereInput[] = [
    // To check with Smobilpay.
    { status: "PENDING", subscription: { statusId: statusIdOf("PAYMENT_PENDING") } },
    // Paid, but the customer has no confirmation yet.
    { ...paid, customerNotifiedAt: null },
    // A person must check, but the team was not warned (also decided by the page).
    { status: "REVIEW", alertedAt: null },
    // Paid, but the staff was not told. Without a mailbox, they wait for it.
    ...(options.hasStaffMailbox ? [{ ...paid, staffNotifiedAt: null }] : []),
  ];

  const createdAt = { lt: new Date(Date.now() - RECOVERY_DELAY_MS) };
  const ids = new Set<string>();
  for (const group of groups) {
    if (ids.size >= limit) break;
    const payments = await prisma.subscriptionPayment.findMany({
      where: { ...group, createdAt, id: { notIn: [...ids] } },
      orderBy: { createdAt: "asc" },
      take: limit - ids.size,
      select: { id: true },
    });
    payments.forEach((payment) => ids.add(payment.id));
  }
  return [...ids];
}

/** The payment whose emails may leave after the customer's page checked it. */
export async function findPaymentIdToNotify(subscriptionId: string): Promise<string | null> {
  const payment = await prisma.subscriptionPayment.findFirst({
    where: { subscriptionId, status: { in: ["SUCCESS", "REVIEW"] } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  return payment?.id ?? null;
}
