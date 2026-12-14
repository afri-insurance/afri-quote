import { describe, expect, it } from "vitest";

import type { NewSubscription } from "@/server/subscription/create-subscription";
import { HEMLE } from "@/server/subscription/products/hemle";
import { startSubscription } from "@/server/subscription/start-subscription";

const OPEN_HEMLE = { ...HEMLE, onlineSubscriptionEnabled: true };

const VALID_SELECTION = {
  formula: "CAPI",
  option: "ESSENTIEL",
  withChild: false,
};

/** Fake dependencies: `signedInUserId` simulates the session. */
function createFakeDependencies(signedInUserId: string | null) {
  const saved: NewSubscription[] = [];

  return {
    saved,
    dependencies: {
      getSignedInUserId: async () => signedInUserId,
      store: {
        async createSubscription(subscription: NewSubscription) {
          saved.push(subscription);
          return "sub-1";
        },
      },
      findSubscribableProduct: (productId: unknown) =>
        productId === "hemle" ? OPEN_HEMLE : null,
    },
  };
}

describe("startSubscription", () => {
  it("refuses a customer who is not signed in and saves nothing", async () => {
    const fake = createFakeDependencies(null);

    const result = await startSubscription(fake.dependencies, {
      productId: "hemle",
      selection: VALID_SELECTION,
    });

    expect(result).toEqual({ ok: false, error: "NOT_SIGNED_IN" });
    expect(fake.saved).toHaveLength(0);
  });

  it("refuses an empty user id", async () => {
    const fake = createFakeDependencies("");

    const result = await startSubscription(fake.dependencies, {
      productId: "hemle",
      selection: VALID_SELECTION,
    });

    expect(result).toEqual({ ok: false, error: "NOT_SIGNED_IN" });
  });

  it("creates the subscription for the signed-in customer", async () => {
    const fake = createFakeDependencies("user-from-session");

    const result = await startSubscription(fake.dependencies, {
      productId: "hemle",
      selection: VALID_SELECTION,
    });

    expect(result).toEqual({
      ok: true,
      subscriptionId: "sub-1",
      premiumAmount: 4_500,
    });
    expect(fake.saved[0]?.userId).toBe("user-from-session");
  });

  it("never uses a user id sent by the browser", async () => {
    const fake = createFakeDependencies("user-from-session");

    await startSubscription(fake.dependencies, {
      productId: "hemle",
      selection: { ...VALID_SELECTION, userId: "someone-else" },
    });

    expect(fake.saved[0]?.userId).toBe("user-from-session");
    expect(fake.saved[0]?.selection).toEqual(VALID_SELECTION);
  });
});