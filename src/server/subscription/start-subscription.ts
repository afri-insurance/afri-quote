import {
  createSubscription,
  type CreateSubscriptionDependencies,
  type CreateSubscriptionResult,
} from "./create-subscription";

export interface StartSubscriptionDependencies
  extends CreateSubscriptionDependencies {
  /** Id of the signed-in customer, read from the server session, or null. */
  getSignedInUserId: () => Promise<string | null>;
}

export type StartSubscriptionResult =
  | CreateSubscriptionResult
  | { ok: false; error: "NOT_SIGNED_IN" };

/**
 * Entry point used when a customer clicks "Souscrire".
 * The customer must be signed in: the user id always comes from the
 * session, never from the browser.
 */
export async function startSubscription(
  dependencies: StartSubscriptionDependencies,
  input: { productId: unknown; selection: unknown },
): Promise<StartSubscriptionResult> {
  const userId = await dependencies.getSignedInUserId();
  if (!userId) {
    return { ok: false, error: "NOT_SIGNED_IN" };
  }

  return createSubscription(dependencies, {
    userId,
    productId: input.productId,
    selection: input.selection,
  });
}