import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { ISubscribePolicyRequestBody } from "@/types/travel";

import type { TravelOrderStatus } from "./order-status";
import type { TravelOrderProcessStore } from "./process-travel-order";

/** Sizes of the database columns. */
const MAX_PROVIDER_STATUS_LENGTH = 30;
/** The page is given this time to finish an order before the recovery helps. */
const RECOVERY_DELAY_MS = 2 * 60 * 1000;

/** Reads and moves travel orders in the database. */
export const prismaTravelOrderProcessStore: TravelOrderProcessStore = {
  async findOrder(orderId) {
    const order = await prisma.travelOrder.findUnique({ where: { id: orderId } });
    return order
      ? {
          ...order,
          status: order.status as TravelOrderStatus,
          subscriptionRequest:
            order.subscriptionRequest as unknown as ISubscribePolicyRequestBody,
        }
      : null;
  },

  async moveOrder(orderId, from, to, changes = {}) {
    const moved = await prisma.travelOrder.updateMany({
      where: { id: orderId, status: from },
      data: {
        ...changes,
        ...(changes.providerStatus
          ? { providerStatus: changes.providerStatus.slice(0, MAX_PROVIDER_STATUS_LENGTH) }
          : {}),
        status: to,
      },
    });
    return moved.count === 1;
  },

  async markEmailSent(orderId) {
    await prisma.travelOrder.updateMany({
      where: { id: orderId },
      data: { emailSentAt: new Date() },
    });
  },

  async markAlerted(orderId) {
    await prisma.travelOrder.updateMany({
      where: { id: orderId },
      data: { alertedAt: new Date() },
    });
  },
};

/** Orders that still need something, oldest change first. */
export async function findUnfinishedTravelOrderIds(limit: number): Promise<string[]> {
  const unfinished: Prisma.TravelOrderWhereInput[] = [
    { status: { in: ["PAYMENT_PENDING", "PAID", "ISSUING"] } },
    { status: "CONTRACT_ISSUED", emailSentAt: null },
    { status: "REVIEW", alertedAt: null },
  ];
  const orders = await prisma.travelOrder.findMany({
    where: {
      OR: unfinished,
      updatedAt: { lt: new Date(Date.now() - RECOVERY_DELAY_MS) },
    },
    orderBy: { updatedAt: "asc" },
    take: limit,
    select: { id: true },
  });
  return orders.map((order) => order.id);
}

/** The latest order made from one offer of a customer's quote, or null. */
export async function findLatestTravelOrderId(quoteCode: string): Promise<string | null> {
  const order = await prisma.travelOrder.findFirst({
    where: { quoteCode },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  return order?.id ?? null;
}
