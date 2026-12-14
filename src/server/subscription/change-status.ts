import { canTransition, type SubscriptionStatus } from "./statuses";

/** Longest reason accepted (size of the database column). */
export const MAX_REASON_LENGTH = 255;

/** A status change ready to be saved. */
export interface StatusChange {
  subscriptionId: string;
  from: SubscriptionStatus;
  to: SubscriptionStatus;
  reason: string | null;
}

/**
 * Where subscription statuses are read and saved.
 * The real implementation uses the database (prisma-status-store.ts);
 * tests use a fake one kept in memory.
 */
export interface SubscriptionStatusStore {
  /** Current status of a subscription, or null if it does not exist. */
  findStatus(subscriptionId: string): Promise<SubscriptionStatus | null>;
  /**
   * Saves the new status and its history row together.
   * Returns false if the status is no longer `change.from`
   * (another request changed it in the meantime).
   */
  saveStatusChange(change: StatusChange): Promise<boolean>;
}

export type ChangeStatusError =
  | "INVALID_REASON"
  | "NOT_FOUND"
  | "FORBIDDEN_TRANSITION"
  | "CONFLICT";

export type ChangeStatusResult =
  | { ok: true; status: SubscriptionStatus }
  | { ok: false; error: ChangeStatusError };

/**
 * Moves a subscription to a new status, following the state machine,
 * and records the change in the status history.
 *
 * Internal function: it does not check who is calling. The caller must
 * first check that the user is allowed to act on this subscription.
 */
export async function changeSubscriptionStatus(
  store: SubscriptionStatusStore,
  input: { subscriptionId: string; to: SubscriptionStatus; reason?: string },
): Promise<ChangeStatusResult> {
  const reason = input.reason?.trim() || null;
  if (reason !== null && reason.length > MAX_REASON_LENGTH) {
    return { ok: false, error: "INVALID_REASON" };
  }

  const current = await store.findStatus(input.subscriptionId);
  if (current === null) {
    return { ok: false, error: "NOT_FOUND" };
  }

  if (!canTransition(current, input.to)) {
    return { ok: false, error: "FORBIDDEN_TRANSITION" };
  }

  const saved = await store.saveStatusChange({
    subscriptionId: input.subscriptionId,
    from: current,
    to: input.to,
    reason,
  });
  if (!saved) {
    return { ok: false, error: "CONFLICT" };
  }

  return { ok: true, status: input.to };
}