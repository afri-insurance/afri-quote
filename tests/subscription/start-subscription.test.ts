import { describe, expect, it } from "vitest";

import { startSubscription } from "@/server/subscription/start-subscription";

import { createFakeCreation } from "./fake-creation-store";

const VALID_SELECTION = {
  formula: "CAPI",
  option: "ESSENTIEL",
  withChild: false,
};

/** Fake dependencies: `signedInUserId` simulates the session. */
function createFakeDependencies(signedInUserId: string | null) {
  const fake = createFakeCreation();
  return {
    saved: fake.saved,
    dependencies: {
      ...fake.dependencies,
      getSignedInUserId: async () => signedInUserId,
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
      keptSignedChoice: false,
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