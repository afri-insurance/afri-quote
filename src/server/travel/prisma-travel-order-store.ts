import "server-only";

import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import type { TravelOrderStore } from "./start-travel-payment";

/** Size of the "providerStatus" column. */
const MAX_PROVIDER_STATUS_LENGTH = 30;

/** True when the database refused a duplicate (same number or same quote). */
function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
  );
}

/** Travel orders saved in the database. */
export const prismaTravelOrderStore: TravelOrderStore = {
  async createOrder(order) {
    try {
      await prisma.travelOrder.create({
        data: {
          id: order.id,
          quoteCode: order.quoteCode,
          planName: order.planName,
          destination: order.destination,
          amount: order.amount,
          channel: order.channel,
          paymentPhone: order.paymentPhone,
          subscriptionRequest:
            order.subscriptionRequest as unknown as Prisma.InputJsonValue,
        },
        select: { id: true },
      });
      return "CREATED";
    } catch (error) {
      if (!isUniqueViolation(error)) {
        throw error;
      }
      const sameQuote = await prisma.travelOrder.findFirst({
        where: { quoteCode: order.quoteCode, status: { not: "PAYMENT_FAILED" } },
        select: { id: true },
      });
      return sameQuote ? "ALREADY_ORDERED" : "ID_TAKEN";
    }
  },

  async saveProviderReference(orderId, ptn, providerStatus) {
    await prisma.travelOrder.updateMany({
      where: { id: orderId, ptn: null },
      data: {
        ptn,
        providerStatus: providerStatus.slice(0, MAX_PROVIDER_STATUS_LENGTH),
      },
    });
  },

  async cancelUnsentOrder(orderId) {
    // Only an order that is still waiting, and that Smobilpay never received.
    await prisma.travelOrder.updateMany({
      where: { id: orderId, status: "PAYMENT_PENDING", ptn: null },
      data: { status: "PAYMENT_FAILED", providerStatus: "NOT_SENT" },
    });
  },
};
