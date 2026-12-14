import { priceSelection } from "./pricing";
import type { ProductConfig } from "./products/types";

/** A new subscription ready to be saved (status DRAFT). */
export interface NewSubscription {
  userId: string;
  productId: string;
  selection: Record<string, string | boolean>;
  premiumAmount: number;
}

/**
 * Where new subscriptions are saved.
 * The real implementation uses the database (prisma-subscription-store.ts);
 * tests use a fake one kept in memory.
 */
export interface SubscriptionCreationStore {
  /**
   * Saves the subscription as DRAFT with its first history row,
   * and returns its id.
   */
  createSubscription(subscription: NewSubscription): Promise<string>;
}

export interface CreateSubscriptionDependencies {
  store: SubscriptionCreationStore;
  /** Returns the product only if its online subscription is enabled. */
  findSubscribableProduct: (productId: unknown) => ProductConfig | null;
}

export type CreateSubscriptionResult =
  | { ok: true; subscriptionId: string; premiumAmount: number }
  | { ok: false; error: "PRODUCT_UNAVAILABLE" | "INVALID_SELECTION" };

/**
 * Starts a subscription from what the customer selected.
 * The premium is always computed here, never taken from the browser.
 *
 * `userId` must come from the server session, never from the browser.
 */
export async function createSubscription(
  dependencies: CreateSubscriptionDependencies,
  input: { userId: string; productId: unknown; selection: unknown },
): Promise<CreateSubscriptionResult> {
  const product = dependencies.findSubscribableProduct(input.productId);
  if (product === null) {
    return { ok: false, error: "PRODUCT_UNAVAILABLE" };
  }

  const priced = priceSelection(product.id, input.selection);
  if (priced === null) {
    return { ok: false, error: "INVALID_SELECTION" };
  }

  const subscriptionId = await dependencies.store.createSubscription({
    userId: input.userId,
    productId: product.id,
    selection: priced.selection,
    premiumAmount: priced.premiumAmount,
  });

  return { ok: true, subscriptionId, premiumAmount: priced.premiumAmount };
}