import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import { statusIdOf } from "../statuses";
import type { PaidSubscription } from "./build-receipt";

async function findPaid(
  where: Prisma.SubscriptionPaymentWhereInput,
  owner?: { userId: string },
): Promise<PaidSubscription | null> {
  const payment = await prisma.subscriptionPayment.findFirst({
    where: {
      ...where,
      status: "SUCCESS",
      subscription: {
        ...owner,
        statusId: { in: [statusIdOf("PAID"), statusIdOf("CONTRACT_ISSUED")] },
      },
    },
    select: {
      subscriptionId: true,
      amount: true,
      channel: true,
      paymentPhone: true,
      ptn: true,
      createdAt: true,
      completedAt: true,
      subscription: {
        select: {
          productId: true,
          quoteSelection: true,
          user: { select: { email: true } },
          persons: {
            select: {
              role: true,
              firstName: true,
              lastName: true,
              birthDate: true,
              birthPlace: true,
              phone: true,
              idDocumentNumber: true,
              taxId: true,
              address: true,
              occupation: true,
            },
          },
          beneficiaries: {
            select: { fullName: true, relationship: true, sharePercent: true },
            orderBy: { position: "asc" },
          },
          signature: { select: { generalTermsVersion: true } },
        },
      },
    },
  });
  if (!payment) {
    return null;
  }
  const { subscription } = payment;
  return {
    subscriptionId: payment.subscriptionId,
    productId: subscription.productId,
    selection: subscription.quoteSelection,
    amount: payment.amount,
    channel: payment.channel,
    paymentPhone: payment.paymentPhone,
    ptn: payment.ptn,
    paidAt: payment.completedAt ?? payment.createdAt,
    customerEmail: subscription.user.email,
    persons: subscription.persons.map((person) => ({
      ...person,
      birthDate: person.birthDate.toISOString().slice(0, 10),
    })),
    beneficiaries: subscription.beneficiaries,
    generalTermsVersion: subscription.signature?.generalTermsVersion ?? null,
  };
}

/** The paid subscription only if it belongs to this user, otherwise null. */
export function findOwnedPaidSubscription(
  subscriptionId: string,
  userId: string,
): Promise<PaidSubscription | null> {
  return findPaid({ subscriptionId }, { userId });
}

/** No ownership check: never call it with an id sent by a browser. */
export function findPaidSubscriptionByPayment(
  paymentId: string,
): Promise<PaidSubscription | null> {
  return findPaid({ id: paymentId });
}
