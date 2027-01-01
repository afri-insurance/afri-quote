/**
 * Subscription state machine.
 *
 * A subscription can only change status by following the rules in
 * ALLOWED_TRANSITIONS. Any other transition is rejected.
 * This file only contains pure functions: no database, no network call.
 */

export const SUBSCRIPTION_STATUSES = [
  "DRAFT",
  "DETAILS_COMPLETED",
  "SIGNED",
  "PAYMENT_PENDING",
  "PAID",
  "CONTRACT_ISSUED",
  "CANCELLED",
] as const;

export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

/** Before the signature: the choice and the insured persons can still be changed. */
export const EDITABLE_STATUSES: readonly SubscriptionStatus[] = [
  "DRAFT",
  "DETAILS_COMPLETED",
];

const ALLOWED_TRANSITIONS: Readonly<
  Record<SubscriptionStatus, readonly SubscriptionStatus[]>
> = {
  DRAFT: ["DETAILS_COMPLETED", "CANCELLED"],
  DETAILS_COMPLETED: ["SIGNED", "CANCELLED"],
  SIGNED: ["PAYMENT_PENDING", "CANCELLED"],
  // Failed or expired payment: back to SIGNED so the customer can retry.
  PAYMENT_PENDING: ["PAID", "SIGNED"],
  // A paid subscription is not cancelled here: refunds follow
  // a separate procedure.
  PAID: ["CONTRACT_ISSUED"],
  CONTRACT_ISSUED: [],
  CANCELLED: [],
};

export class ForbiddenTransitionError extends Error {
  constructor(
    public readonly from: SubscriptionStatus,
    public readonly to: SubscriptionStatus,
  ) {
    super(`Forbidden transition: ${from} -> ${to}`);
    this.name = "ForbiddenTransitionError";
  }
}

/** Checks that an unknown value (database, request) is an existing status. */
export function isValidStatus(value: unknown): value is SubscriptionStatus {
  return (
    typeof value === "string" &&
    (SUBSCRIPTION_STATUSES as readonly string[]).includes(value)
  );
}

/** Tells whether a subscription can go from status `from` to status `to`. */
export function canTransition(
  from: SubscriptionStatus,
  to: SubscriptionStatus,
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/** Returns `to` if the transition is allowed, otherwise throws an error. */
export function assertTransition(
  from: SubscriptionStatus,
  to: SubscriptionStatus,
): SubscriptionStatus {
  if (!canTransition(from, to)) {
    throw new ForbiddenTransitionError(from, to);
  }
  return to;
}

/**
 * Database id of a status. Ids follow the order of SUBSCRIPTION_STATUSES,
 * starting at 1 (checked against the migration by a test).
 */
export function statusIdOf(status: SubscriptionStatus): number {
  return SUBSCRIPTION_STATUSES.indexOf(status) + 1;
}

/** Status code of a database id. Throws if the id is unknown. */
export function statusCodeOf(id: number): SubscriptionStatus {
  const status = SUBSCRIPTION_STATUSES[id - 1];
  if (!Number.isInteger(id) || status === undefined) {
    throw new Error(`Unknown subscription status id: ${id}`);
  }
  return status;
}