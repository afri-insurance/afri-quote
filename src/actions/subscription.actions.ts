"use server";

import { getServerSession } from "next-auth";

import { authOptions } from "@/auth";
import { getSubscribableProduct } from "@/server/subscription/products";
import { prismaPersonsStore } from "@/server/subscription/prisma-persons-store";
import { prismaSubscriptionStore } from "@/server/subscription/prisma-subscription-store";
import {
  saveSubscriptionPersons,
  type SavePersonsResult,
} from "@/server/subscription/save-persons";
import {
  startSubscription,
  type StartSubscriptionResult,
} from "@/server/subscription/start-subscription";

async function getSignedInUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.id ?? null;
}

/**
 * Server action called by the "Souscrire" button.
 * Public endpoint: anyone can call it with any values, so both
 * parameters are treated as unknown and checked on the server.
 */
export async function startSubscriptionAction(
  productId: unknown,
  selection: unknown,
): Promise<StartSubscriptionResult> {
  return startSubscription(
    {
      getSignedInUserId,
      store: prismaSubscriptionStore,
      findSubscribableProduct: getSubscribableProduct,
    },
    { productId, selection },
  );
}

/**
 * Server action called by the "insured persons" form.
 * Public endpoint: both parameters are unknown and checked on the server;
 * only the owner of the subscription can save, and only before signing.
 */
export async function saveSubscriptionPersonsAction(
  subscriptionId: unknown,
  persons: unknown,
): Promise<SavePersonsResult> {
  return saveSubscriptionPersons(
    {
      store: prismaPersonsStore,
      getSignedInUserId,
      findSubscribableProduct: getSubscribableProduct,
      today: () => new Date(),
    },
    { subscriptionId, persons },
  );
}