/**
 * Life of a travel insurance order.
 * Pure functions: no database, no network call.
 */

export const TRAVEL_ORDER_STATUSES = [
  "PAYMENT_PENDING",
  "PAYMENT_FAILED",
  "PAID",
  "ISSUING",
  "CONTRACT_ISSUED",
  "REVIEW",
] as const;

export type TravelOrderStatus = (typeof TRAVEL_ORDER_STATUSES)[number];

const ALLOWED_TRANSITIONS: Readonly<
  Record<TravelOrderStatus, readonly TravelOrderStatus[]>
> = {
  PAYMENT_PENDING: ["PAYMENT_FAILED", "PAID", "REVIEW"],
  PAYMENT_FAILED: [],
  PAID: ["ISSUING"],
  // The contract is being created. Without a clear answer, a person must
  // check: trying again could create a second contract.
  ISSUING: ["CONTRACT_ISSUED", "REVIEW"],
  CONTRACT_ISSUED: [],
  // Only a person moves an order out of REVIEW.
  REVIEW: ["PAYMENT_FAILED", "PAID", "CONTRACT_ISSUED"],
};

/** Tells whether an order can go from status `from` to status `to`. */
export function canMoveTravelOrder(
  from: TravelOrderStatus,
  to: TravelOrderStatus,
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/**
 * Tells whether an order prevents a new payment for the same quote.
 * Only a failed payment can be tried again: the customer is never charged twice.
 */
export function blocksNewPayment(status: TravelOrderStatus): boolean {
  return status !== "PAYMENT_FAILED";
}