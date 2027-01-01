import "server-only";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";

import type { RunExclusively, SubscriptionCreationStore } from "./create-subscription";
import { UNPAID_STATUSES } from "./open-subscription";
import { EDITABLE_STATUSES, statusCodeOf, statusIdOf } from "./statuses";

function createStore(tx: Prisma.TransactionClient): SubscriptionCreationStore {
  return {
    async findUnpaidSubscriptions(userId, productId) {
      const subscriptions = await tx.subscription.findMany({
        where: { userId, productId, statusId: { in: UNPAID_STATUSES.map(statusIdOf) } },
        select: {
          id: true,
          quoteSelection: true,
          premiumAmount: true,
          statusId: true,
          updatedAt: true,
        },
      });
      return subscriptions.map(({ quoteSelection, statusId, ...subscription }) => ({
        ...subscription,
        selection: quoteSelection,
        status: statusCodeOf(statusId),
      }));
    },

    async createSubscription(subscription) {
      const draftId = statusIdOf("DRAFT");
      const created = await tx.subscription.create({
        data: {
          userId: subscription.userId,
          productId: subscription.productId,
          quoteSelection: subscription.selection,
          premiumAmount: subscription.premiumAmount,
          statusId: draftId,
          statusHistory: {
            create: {
              fromStatusId: null,
              toStatusId: draftId,
              reason: "Subscription created",
            },
          },
        },
        select: { id: true },
      });
      return created.id;
    },

    async replaceChoice(subscriptionId, choice, historyReason) {
      // The condition on the status protects what the customer signed.
      const updated = await tx.subscription.updateMany({
        where: {
          id: subscriptionId,
          statusId: { in: EDITABLE_STATUSES.map(statusIdOf) },
        },
        data: { quoteSelection: choice.selection, premiumAmount: choice.premiumAmount },
      });
      if (updated.count !== 1) {
        return false;
      }
      if (historyReason !== null) {
        // The update above locked the row: this is still its status.
        const { statusId } = await tx.subscription.findUniqueOrThrow({
          where: { id: subscriptionId },
          select: { statusId: true },
        });
        await tx.subscriptionStatusHistory.create({
          data: {
            subscriptionId,
            fromStatusId: statusId,
            toStatusId: statusId,
            reason: historyReason,
          },
        });
      }
      return true;
    },
  };
}

/** One transaction, with a lock on the customer and the product. */
export const runSubscriptionCreation: RunExclusively = (
  { userId, productId },
  work,
) =>
  prisma.$transaction(async (tx) => {
    // Released by the database at the end of the transaction.
    const lockName = `subscription:${userId}:${productId}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockName}, 0))`;
    return work(createStore(tx));
  });
