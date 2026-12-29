import "server-only";

import { prisma } from "@/lib/prisma";

import type { Beneficiary } from "./beneficiaries/validate-beneficiaries";
import { statusCodeOf, type SubscriptionStatus } from "./statuses";

/** A person already saved, in the format of the form's fields. */
export interface SavedPerson {
  role: string;
  firstName: string;
  lastName: string;
  /** "YYYY-MM-DD", the format of a date field. */
  birthDate: string;
  /** Null if saved before it was asked. */
  birthPlace: string | null;
  phone: string | null;
  idDocumentNumber: string | null;
  taxId: string | null;
  /** Policyholder only. Null if saved before it was asked. */
  address: string | null;
  /** Policyholder only. Null if saved before it was asked. */
  occupation: string | null;
}

export interface SubscriptionPageData {
  id: string;
  productId: string;
  selection: unknown;
  premiumAmount: number;
  status: SubscriptionStatus;
  persons: SavedPerson[];
  beneficiaries: Beneficiary[];
  /** Address of the customer's account. */
  customerEmail: string | null;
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
    beneficiaries: subscription.beneficiaries,
    customerEmail: subscription.user.email,
  };
}