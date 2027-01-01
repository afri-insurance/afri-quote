import type {
  CreateSubscriptionDependencies,
  NewSubscription,
  UnpaidSubscription,
} from "@/server/subscription/create-subscription";
import { HEMLE } from "@/server/subscription/products/hemle";

/** Hemlé with its online subscription switched on, for tests only. */
const OPEN_HEMLE = { ...HEMLE, onlineSubscriptionEnabled: true };

export const NOW = new Date("2026-12-29T10:00:00Z");

export function daysAgo(days: number): Date {
  return new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);
}

/** In-memory store used instead of the database in tests. */
export function createFakeCreation(existing: UnpaidSubscription[] = []) {
  const saved: NewSubscription[] = [];
  const subscriptions = existing.map((subscription) => ({ ...subscription }));
  /** Reasons added to the status history when a choice is replaced. */
  const history: string[] = [];
  const askedFor: { userId: string; productId: string }[] = [];

  const dependencies: CreateSubscriptionDependencies = {
    now: () => NOW,
    findSubscribableProduct: (productId) => (productId === "hemle" ? OPEN_HEMLE : null),
    runExclusively: (customer, work) => {
      askedFor.push(customer);
      return work({
        async findUnpaidSubscriptions() {
          return subscriptions;
        },
        async createSubscription(subscription) {
          saved.push(subscription);
          return `sub-${saved.length}`;
        },
        async replaceChoice(subscriptionId, choice, historyReason) {
          const found = subscriptions.find(({ id }) => id === subscriptionId);
          if (found?.status !== "DRAFT" && found?.status !== "DETAILS_COMPLETED") {
            return false;
          }
          Object.assign(found, choice);
          if (historyReason !== null) {
            history.push(historyReason);
          }
          return true;
        },
      });
    },
  };

  return { saved, subscriptions, history, askedFor, dependencies };
}
