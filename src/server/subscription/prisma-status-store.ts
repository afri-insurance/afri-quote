import "server-only";

import { prisma } from "@/lib/prisma";

import type { StatusChange, SubscriptionStatusStore } from "./change-status";
import { statusCodeOf, statusIdOf } from "./statuses";

/** Subscription status store backed by the database. */
export const prismaStatusStore: SubscriptionStatusStore = {
  async findStatus(subscriptionId) {
    const subscription = await prisma.subscription.findUnique({
      where: { id: subscriptionId },
      select: { statusId: true },
    });
    return subscription ? statusCodeOf(subscription.statusId) : null;
  },

  async saveStatusChange(change: StatusChange) {
    const fromId = statusIdOf(change.from);
    const toId = statusIdOf(change.to);

    return prisma.$transaction(async (tx) => {
      // Only updates the row if its status is still `from`.
      const updated = await tx.subscription.updateMany({
        where: { id: change.subscriptionId, statusId: fromId },
        data: { statusId: toId },
      });
      if (updated.count !== 1) {
        return false;
      }

      await tx.subscriptionStatusHistory.create({
        data: {
          subscriptionId: change.subscriptionId,
          fromStatusId: fromId,
          toStatusId: toId,
          reason: change.reason,
        },
      });
      return true;
    });
  },
};