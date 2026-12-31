import {
  describeReplacedChoice,
  type CreateSubscriptionDependencies,
} from "./create-subscription";
import { priceSelection } from "./pricing";

export interface ChangeChoiceDependencies
  extends Pick<
    CreateSubscriptionDependencies,
    "runExclusively" | "findSubscribableProduct"
  > {
  getSignedInUserId: () => Promise<string | null>;
  /** Product of the subscription only if it belongs to this user, otherwise null. */
  findOwnedProductId: (subscriptionId: string, userId: string) => Promise<string | null>;
}

export type ChangeChoiceResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "NOT_SIGNED_IN"
        | "NOT_FOUND"
        | "NOT_EDITABLE"
        | "PRODUCT_UNAVAILABLE"
        | "INVALID_SELECTION";
    };

/**
 * Replaces the choice (formula, option...) of ONE subscription, from the
 * customer space. Only its owner can do it, and only before signing.
 * The premium is always computed here, never taken from the browser.
 */
export async function changeSubscriptionChoice(
  dependencies: ChangeChoiceDependencies,
  input: { subscriptionId: unknown; selection: unknown },
): Promise<ChangeChoiceResult> {
  const userId = await dependencies.getSignedInUserId();
  if (!userId) {
    return { ok: false, error: "NOT_SIGNED_IN" };
  }

  // Unknown and someone else's subscription get the same answer.
  const { subscriptionId } = input;
  const productId =
    typeof subscriptionId === "string"
      ? await dependencies.findOwnedProductId(subscriptionId, userId)
      : null;
  if (productId === null) {
    return { ok: false, error: "NOT_FOUND" };
  }

  if (dependencies.findSubscribableProduct(productId) === null) {
    return { ok: false, error: "PRODUCT_UNAVAILABLE" };
  }
  const choice = priceSelection(productId, input.selection);
  if (choice === null) {
    return { ok: false, error: "INVALID_SELECTION" };
  }

  // Same lock as "Souscrire": the previous choice cannot change meanwhile.
  return dependencies.runExclusively({ userId, productId }, async (store) => {
    const unpaid = await store.findUnpaidSubscriptions(userId, productId);
    const current = unpaid.find(({ id }) => id === subscriptionId);
    const replaced =
      current !== undefined &&
      (await store.replaceChoice(
        current.id,
        choice,
        describeReplacedChoice(current, choice),
      ));
    return replaced ? { ok: true } : { ok: false, error: "NOT_EDITABLE" };
  });
}
