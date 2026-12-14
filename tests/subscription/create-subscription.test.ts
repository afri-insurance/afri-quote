import { describe, expect, it } from "vitest";

import {
  createSubscription,
  type NewSubscription,
} from "@/server/subscription/create-subscription";
import { getSubscribableProduct } from "@/server/subscription/products";
import { HEMLE } from "@/server/subscription/products/hemle";

/** Hemlé with its online subscription switched on, for tests only. */
const OPEN_HEMLE = { ...HEMLE, onlineSubscriptionEnabled: true };

/** In-memory store used instead of the database in tests. */
function createFakeDependencies() {
  const saved: NewSubscription[] = [];

  return {
    saved,
    dependencies: {
      store: {
        async createSubscription(subscription: NewSubscription) {
          saved.push(subscription);
          return `sub-${saved.length}`;
        },
      },
      findSubscribableProduct: (productId: unknown) =>
        productId === "hemle" ? OPEN_HEMLE : null,
    },
  };
}

const VALID_SELECTION = {
  formula: "CAPI",
  option: "ESSENTIEL",
  withChild: false,
};

describe("createSubscription", () => {
  it("creates a draft with the price computed by the server", async () => {
    const fake = createFakeDependencies();

    const result = await createSubscription(fake.dependencies, {
      userId: "user-1",
      productId: "hemle",
      selection: VALID_SELECTION,
    });

    expect(result).toEqual({
      ok: true,
      subscriptionId: "sub-1",
      premiumAmount: 4_500,
    });
    expect(fake.saved).toEqual([
      {
        userId: "user-1",
        productId: "hemle",
        selection: VALID_SELECTION,
        premiumAmount: 4_500,
      },
    ]);
  });

  it("ignores a price sent by the browser", async () => {
    const fake = createFakeDependencies();

    await createSubscription(fake.dependencies, {
      userId: "user-1",
      productId: "hemle",
      selection: { ...VALID_SELECTION, premiumAmount: 1 },
    });

    expect(fake.saved[0]?.premiumAmount).toBe(4_500);
    expect(fake.saved[0]?.selection).toEqual(VALID_SELECTION);
  });

  it("refuses a product that is unknown or closed", async () => {
    const fake = createFakeDependencies();

    const result = await createSubscription(fake.dependencies, {
      userId: "user-1",
      productId: "auto",
      selection: VALID_SELECTION,
    });

    expect(result).toEqual({ ok: false, error: "PRODUCT_UNAVAILABLE" });
    expect(fake.saved).toHaveLength(0);
  });

  it("refuses an invalid selection and saves nothing", async () => {
    const fake = createFakeDependencies();

    const result = await createSubscription(fake.dependencies, {
      userId: "user-1",
      productId: "hemle",
      selection: { formula: "GOLD", option: "ESSENTIEL", withChild: false },
    });

    expect(result).toEqual({ ok: false, error: "INVALID_SELECTION" });
    expect(fake.saved).toHaveLength(0);
  });

  it("is blocked for Hemlé with the real product list (switch off)", async () => {
    const fake = createFakeDependencies();

    const result = await createSubscription(
      { ...fake.dependencies, findSubscribableProduct: getSubscribableProduct },
      { userId: "user-1", productId: "hemle", selection: VALID_SELECTION },
    );

    expect(result).toEqual({ ok: false, error: "PRODUCT_UNAVAILABLE" });
    expect(fake.saved).toHaveLength(0);
  });
});