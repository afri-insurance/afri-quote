import { describe, expect, it, vi } from "vitest";

import {
  createSubscription,
  type UnpaidSubscription,
} from "@/server/subscription/create-subscription";
import { getSubscribableProduct } from "@/server/subscription/products";
import type { SubscriptionStatus } from "@/server/subscription/statuses";

import { createFakeCreation, daysAgo } from "./fake-creation-store";

/** The switch is read as off, whatever its real value: these tests check what it blocks. */
vi.mock("@/server/subscription/products/hemle", async (importOriginal) => {
  const { HEMLE } = await importOriginal<typeof import("@/server/subscription/products/hemle")>();
  return { HEMLE: { ...HEMLE, onlineSubscriptionEnabled: false } };
});

const VALID_SELECTION = {
  formula: "CAPI",
  option: "ESSENTIEL",
  withChild: false,
};

const INPUT = { userId: "user-1", productId: "hemle", selection: VALID_SELECTION };

/** A subscription already started, with another choice and another price. */
function existing(changes: Partial<UnpaidSubscription> = {}): UnpaidSubscription {
  return {
    id: "existing",
    selection: { formula: "COUPLE", option: "CONFORT", withChild: true },
    premiumAmount: 20_000,
    status: "DRAFT",
    updatedAt: daysAgo(2),
    ...changes,
  };
}

describe("createSubscription", () => {
  it("creates a draft with the price computed by the server", async () => {
    const fake = createFakeCreation();

    expect(await createSubscription(fake.dependencies, INPUT)).toEqual({
      ok: true,
      subscriptionId: "sub-1",
      premiumAmount: 4_500,
      keptSignedChoice: false,
    });
    expect(fake.saved).toEqual([{ ...INPUT, premiumAmount: 4_500 }]);
  });

  it("ignores a price sent by the browser", async () => {
    const fake = createFakeCreation();

    await createSubscription(fake.dependencies, {
      ...INPUT,
      selection: { ...VALID_SELECTION, premiumAmount: 1 },
    });

    expect(fake.saved[0]?.premiumAmount).toBe(4_500);
    expect(fake.saved[0]?.selection).toEqual(VALID_SELECTION);
  });

  it("refuses a product that is unknown or closed", async () => {
    const fake = createFakeCreation();

    const result = await createSubscription(fake.dependencies, {
      ...INPUT,
      productId: "auto",
    });

    expect(result).toEqual({ ok: false, error: "PRODUCT_UNAVAILABLE" });
    expect(fake.saved).toHaveLength(0);
  });

  it("refuses an invalid selection and changes nothing", async () => {
    const fake = createFakeCreation([existing()]);

    const result = await createSubscription(fake.dependencies, {
      ...INPUT,
      selection: { formula: "GOLD", option: "ESSENTIEL", withChild: false },
    });

    expect(result).toEqual({ ok: false, error: "INVALID_SELECTION" });
    expect(fake.saved).toHaveLength(0);
    expect(fake.subscriptions).toEqual([existing()]);
  });

  it("is blocked for Hemlé while the switch is off", async () => {
    const fake = createFakeCreation();

    const result = await createSubscription(
      { ...fake.dependencies, findSubscribableProduct: getSubscribableProduct },
      INPUT,
    );

    expect(result).toEqual({ ok: false, error: "PRODUCT_UNAVAILABLE" });
    expect(fake.saved).toHaveLength(0);
  });
});

describe("createSubscription with a subscription in progress", () => {
  it("works alone for this customer and this product", async () => {
    const fake = createFakeCreation();
    await createSubscription(fake.dependencies, INPUT);
    expect(fake.askedFor).toEqual([{ userId: "user-1", productId: "hemle" }]);
  });

  it.each<SubscriptionStatus>(["DRAFT", "DETAILS_COMPLETED"])(
    "resumes %s with the new choice and its price",
    async (status) => {
      const fake = createFakeCreation([existing({ status })]);

      expect(await createSubscription(fake.dependencies, INPUT)).toEqual({
        ok: true,
        subscriptionId: "existing",
        premiumAmount: 4_500,
        keptSignedChoice: false,
      });
      expect(fake.saved).toHaveLength(0);
      expect(fake.subscriptions).toEqual([
        existing({ status, selection: VALID_SELECTION, premiumAmount: 4_500 }),
      ]);
      expect(fake.history).toEqual([
        'Choice changed, before: 20000 FCFA {"formula":"COUPLE","option":"CONFORT","withChild":true}',
      ]);
    },
  );

  it.each<SubscriptionStatus>(["SIGNED", "PAYMENT_PENDING"])(
    "resumes %s without changing what was signed, and says so",
    async (status) => {
      const fake = createFakeCreation([existing({ status })]);

      expect(await createSubscription(fake.dependencies, INPUT)).toEqual({
        ok: true,
        subscriptionId: "existing",
        premiumAmount: 20_000,
        keptSignedChoice: true,
      });
      expect(fake.saved).toHaveLength(0);
      expect(fake.subscriptions).toEqual([existing({ status })]);
      expect(fake.history).toEqual([]);
    },
  );

  it("has nothing to say when the signed choice is the same", async () => {
    const fake = createFakeCreation([
      existing({
        status: "SIGNED",
        // The database does not keep the order of the fields.
        selection: { withChild: false, option: "ESSENTIEL", formula: "CAPI" },
      }),
    ]);

    expect(await createSubscription(fake.dependencies, INPUT)).toMatchObject({
      subscriptionId: "existing",
      keptSignedChoice: false,
    });
  });

  it("starts a new one when the last activity is too old, and keeps the old one", async () => {
    const old = existing({ updatedAt: daysAgo(15) });
    const fake = createFakeCreation([old]);

    expect(await createSubscription(fake.dependencies, INPUT)).toMatchObject({
      subscriptionId: "sub-1",
    });
    expect(fake.subscriptions).toEqual([old]);
  });
});
