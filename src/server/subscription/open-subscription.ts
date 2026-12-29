/**
 * Unpaid subscriptions: how long they are kept in sight, and which one is
 * THE subscription in progress of a customer for a product.
 * Used both when a customer clicks "Souscrire" and in the customer space, so
 * that the subscription shown is always the one that is resumed.
 * Pure functions: no database, no network call.
 */
import type { SubscriptionStatus } from "./statuses";

/** Days without activity after which an unpaid subscription is hidden. */
export const DRAFT_LIFETIME_DAYS = 14;
const DRAFT_LIFETIME_MS = DRAFT_LIFETIME_DAYS * 24 * 60 * 60 * 1000;

const EXPIRING_STATUSES: readonly SubscriptionStatus[] = [
  "DRAFT",
  "DETAILS_COMPLETED",
  "SIGNED",
];

/** Started but not paid. */
export const UNPAID_STATUSES: readonly SubscriptionStatus[] = [
  ...EXPIRING_STATUSES,
  "PAYMENT_PENDING",
];

export interface SubscriptionActivity {
  status: SubscriptionStatus;
  /** Last activity of the customer on the subscription. */
  updatedAt: Date;
}

/**
 * When the subscription stops being shown, or null if it never does.
 * A payment being processed never expires: the money may already be taken.
 */
export function expiryDateOf({ status, updatedAt }: SubscriptionActivity): Date | null {
  return EXPIRING_STATUSES.includes(status)
    ? new Date(updatedAt.getTime() + DRAFT_LIFETIME_MS)
    : null;
}

/** Unpaid, and not expired. */
export function isInProgress(subscription: SubscriptionActivity, now: Date): boolean {
  if (!UNPAID_STATUSES.includes(subscription.status)) {
    return false;
  }
  const expiresAt = expiryDateOf(subscription);
  return expiresAt === null || now.getTime() < expiresAt.getTime();
}

/**
 * The subscription in progress among those of ONE customer for ONE product.
 * A payment being processed comes first, otherwise the latest activity.
 */
export function pickInProgress<T extends SubscriptionActivity>(
  subscriptions: readonly T[],
  now: Date,
): T | null {
  const [first] = subscriptions
    .filter((subscription) => isInProgress(subscription, now))
    .sort(
      (a, b) =>
        Number(b.status === "PAYMENT_PENDING") - Number(a.status === "PAYMENT_PENDING") ||
        b.updatedAt.getTime() - a.updatedAt.getTime(),
    );
  return first ?? null;
}
