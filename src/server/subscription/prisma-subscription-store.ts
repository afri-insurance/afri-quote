import "server-only";

import { prisma } from "@/lib/prisma";

import type { SubscriptionCreationStore } from "./create-subscription";
import { statusIdOf } from "./statuses";

/** Subscription creation store backed by the database. */
export const prismaSubscriptionStore: SubscriptionCreationStore = {
  async createSubscription(subscription) {
    const draftId = statusIdOf("DRAFT");

    // Nested create: Prisma saves the subscription and its first
    // history row in one transaction.
    const created = await prisma.subscription.create({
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
};