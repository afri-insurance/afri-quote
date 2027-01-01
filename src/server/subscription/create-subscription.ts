import { MAX_REASON_LENGTH } from "./change-status";
import { pickInProgress } from "./open-subscription";
import { priceSelection } from "./pricing";
import type { ProductConfig } from "./products/types";
import type { SubscriptionStatus } from "./statuses";

/** What the customer selected, checked and priced by the server. */
export interface SubscriptionChoice {
  selection: Record<string, string | number | boolean>;
  premiumAmount: number;
}

/** A new subscription ready to be saved (status DRAFT). */
export interface NewSubscription extends SubscriptionChoice {
  userId: string;
  productId: string;
}

/** A subscription the customer already has, not paid yet. */
export interface UnpaidSubscription {
  id: string;
  selection: unknown;
  premiumAmount: number;
  status: SubscriptionStatus;
  updatedAt: Date;
}

/** Reads and writes available while creating or resuming a subscription. */
export interface SubscriptionCreationStore {
  /** Unpaid subscriptions of this customer for this product, expired or not. */
  findUnpaidSubscriptions(
    userId: string,
    productId: string,
  ): Promise<UnpaidSubscription[]>;
  /**
   * Saves the subscription as DRAFT with its first history row,
   * and returns its id.
   */
  createSubscription(subscription: NewSubscription): Promise<string>;
  /**
   * Replaces the choice of a subscription, which counts as activity, and adds
   * `historyReason` to its status history (null: nothing to add).
   * Returns false, and changes nothing, if it is already signed.
   */
  replaceChoice(
    subscriptionId: string,
    choice: SubscriptionChoice,
    historyReason: string | null,
  ): Promise<boolean>;
}

/**
 * Runs `work` alone for this customer and product: a second click made at the
 * same time waits, then finds the subscription saved by the first one.
 * The real implementation uses the database (prisma-subscription-store.ts);
 * tests use a fake one kept in memory.
 */
export type RunExclusively = <T>(
  customer: { userId: string; productId: string },
  work: (store: SubscriptionCreationStore) => Promise<T>,
) => Promise<T>;

export interface CreateSubscriptionDependencies {
  runExclusively: RunExclusively;
  /** Returns the product only if its online subscription is enabled. */
  findSubscribableProduct: (productId: unknown) => ProductConfig | null;
  now: () => Date;
}

export type CreateSubscriptionResult =
  | {
      ok: true;
      subscriptionId: string;
      premiumAmount: number;
      /**
       * True when the customer already signed a DIFFERENT choice: the signed
       * one is kept, and the customer must be told.
       */
      keptSignedChoice: boolean;
    }
  | { ok: false; error: "PRODUCT_UNAVAILABLE" | "INVALID_SELECTION" };

/** Same choice, whatever the order of the fields. */
function isSameSelection(
  saved: unknown,
  selection: SubscriptionChoice["selection"],
): boolean {
  if (typeof saved !== "object" || saved === null) {
    return false;
  }
  const savedEntries = Object.entries(saved);
  return (
    savedEntries.length === Object.keys(selection).length &&
    savedEntries.every(([field, value]) => selection[field] === value)
  );
}

/**
 * What to keep in the history when a choice is replaced: the previous one and
 * its price. Null if nothing changes. The age is left out: the history never
 * holds personal data.
 */
export function describeReplacedChoice(
  previous: Pick<UnpaidSubscription, "selection" | "premiumAmount">,
  choice: SubscriptionChoice,
): string | null {
  if (
    previous.premiumAmount === choice.premiumAmount &&
    isSameSelection(previous.selection, choice.selection)
  ) {
    return null;
  }
  const selection = JSON.stringify(previous.selection, (field, value) =>
    field === "age" ? undefined : value,
  );
  return `Choice changed, before: ${previous.premiumAmount} FCFA ${selection}`.slice(
    0,
    MAX_REASON_LENGTH,
  );
}

/**
 * Starts a subscription from what the customer selected, or resumes the one in
 * progress for this product: a customer has at most one.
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
  const { selection, premiumAmount } = priced;
  const customer = { userId: input.userId, productId: product.id };

  return dependencies.runExclusively(customer, async (store) => {
    const current = pickInProgress(
      await store.findUnpaidSubscriptions(customer.userId, customer.productId),
      dependencies.now(),
    );

    if (current === null) {
      const subscriptionId = await store.createSubscription({
        ...customer,
        selection,
        premiumAmount,
      });
      return { ok: true, subscriptionId, premiumAmount, keptSignedChoice: false };
    }

    // Not signed yet: the persons already typed are kept, with the new choice.
    if (
      await store.replaceChoice(current.id, priced, describeReplacedChoice(current, priced))
    ) {
      return {
        ok: true,
        subscriptionId: current.id,
        premiumAmount,
        keptSignedChoice: false,
      };
    }

    // Signed: what was signed, and its price, never change.
    return {
      ok: true,
      subscriptionId: current.id,
      premiumAmount: current.premiumAmount,
      keptSignedChoice: !isSameSelection(current.selection, selection),
    };
  });
}
