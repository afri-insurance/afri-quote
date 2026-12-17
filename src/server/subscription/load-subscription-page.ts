import "server-only";

import { prisma } from "@/lib/prisma";

import { statusCodeOf, type SubscriptionStatus } from "./statuses";

/** A person already saved, in the format of the form's fields. */
export interface SavedPerson {
  role: string;
  firstName: string;
  lastName: string;
  /** "YYYY-MM-DD", the format of a date field. */
  birthDate: string;
  phone: string | null;
  idDocumentNumber: string | null;
}

export interface SubscriptionPageData {
  id: string;
  productId: string;
  selection: unknown;
  premiumAmount: number;
  status: SubscriptionStatus;
  persons: SavedPerson[];
}

/**
 * Data for the subscription page, only if the subscription belongs to
 * this user (ownership is part of the query). Otherwise null.
 */
export async function loadOwnedSubscription(
  subscriptionId: string,
  userId: string,
): Promise<SubscriptionPageData | null> {
  if (subscriptionId.length === 0 || subscriptionId.length > 191) {
    return null;
  }
  const subscription = await prisma.subscription.findFirst({
    where: { id: subscriptionId, userId },
    select: {
      id: true,
      productId: true,
      quoteSelection: true,
      premiumAmount: true,
      statusId: true,
      persons: {
        select: {
          role: true,
          firstName: true,
          lastName: true,
          birthDate: true,
          phone: true,
          idDocumentNumber: true,
        },
      },
    },
  });
  if (!subscription) {
    return null;
  }
  return {
    id: subscription.id,
    productId: subscription.productId,
    selection: subscription.quoteSelection,
    premiumAmount: subscription.premiumAmount,
    status: statusCodeOf(subscription.statusId),
    persons: subscription.persons.map((person) => ({
      ...person,
      birthDate: person.birthDate.toISOString().slice(0, 10),
    })),
  };
}