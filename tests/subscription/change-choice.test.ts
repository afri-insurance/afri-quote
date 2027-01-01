import { describe, expect, it } from "vitest";

import {
  changeSubscriptionChoice,
  type ChangeChoiceDependencies,
} from "@/server/subscription/change-choice";
import {
  describeReplacedChoice,
  type UnpaidSubscription,
} from "@/server/subscription/create-subscription";
import type { SubscriptionStatus } from "@/server/subscription/statuses";

import { createFakeCreation, daysAgo } from "./fake-creation-store";

const OLD_SELECTION = { formula: "COUPLE", option: "CONFORT", withChild: true };
const NEW_SELECTION = { formula: "CAPI", option: "ESSENTIEL", withChild: false };

function setUp(
  changes: Partial<UnpaidSubscription> = {},
  dependencies: Partial<ChangeChoiceDependencies> = {},
) {
  const before: UnpaidSubscription = {
    id: "sub1",
    selection: OLD_SELECTION,
    premiumAmount: 20_000,
    status: "DRAFT",
    updatedAt: daysAgo(2),
    ...changes,
  };
  // The customer started another one more recently: it must not be touched.
  const other = { ...before, id: "sub2", updatedAt: daysAgo(1) };
  const fake = createFakeCreation([before, other]);
  const change = (selection: unknown = NEW_SELECTION, subscriptionId: unknown = "sub1") =>
    changeSubscriptionChoice(
      {
        ...fake.dependencies,
        getSignedInUserId: async () => "user-1",
        findOwnedProductId: async (id, userId) =>
          id === "sub1" && userId === "user-1" ? "hemle" : null,
        ...dependencies,
      },
      { subscriptionId, selection },
    );
  return { fake, before, other, change };
}

describe("changeSubscriptionChoice", () => {
  it.each<SubscriptionStatus>(["DRAFT", "DETAILS_COMPLETED"])(
    "replaces the choice of %s, priced by the server, and keeps the old one in the history",
    async (status) => {
      const { fake, before, other, change } = setUp({ status });

      expect(await change({ ...NEW_SELECTION, premiumAmount: 1 })).toEqual({ ok: true });
      expect(fake.subscriptions).toEqual([
        { ...before, selection: NEW_SELECTION, premiumAmount: 4_500 },
        other,
      ]);
      expect(fake.history).toEqual([
        'Choice changed, before: 20000 FCFA {"formula":"COUPLE","option":"CONFORT","withChild":true}',
      ]);
      expect(fake.saved).toHaveLength(0);
    },
  );

  it.each<SubscriptionStatus>(["SIGNED", "PAYMENT_PENDING"])(
    "refuses to change %s",
    async (status) => {
      const { fake, before, other, change } = setUp({ status });
      expect(await change()).toEqual({ ok: false, error: "NOT_EDITABLE" });
      expect(fake.subscriptions).toEqual([before, other]);
      expect(fake.history).toEqual([]);
    },
  );

  it("refuses a paid one, which is not among the unpaid ones", async () => {
    const { change } = setUp({}, { findOwnedProductId: async () => "hemle" });
    expect(await change(NEW_SELECTION, "paid")).toEqual({ ok: false, error: "NOT_EDITABLE" });
  });

  it.each([
    ["a visitor", { getSignedInUserId: async () => null }, "NOT_SIGNED_IN"],
    ["another customer", { getSignedInUserId: async () => "user-2" }, "NOT_FOUND"],
    ["a closed product", { findSubscribableProduct: () => null }, "PRODUCT_UNAVAILABLE"],
  ])("refuses %s", async (_name, dependencies, error) => {
    const { fake, before, other, change } = setUp({}, dependencies);
    expect(await change()).toEqual({ ok: false, error });
    expect(fake.subscriptions).toEqual([before, other]);
  });

  it("refuses an invalid id or an invalid choice", async () => {
    const { change } = setUp();
    expect(await change(NEW_SELECTION, { id: "sub1" })).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await change({ formula: "GOLD" })).toEqual({ ok: false, error: "INVALID_SELECTION" });
  });

  it("adds nothing to the history when the choice is the same", async () => {
    const { fake, change } = setUp({ selection: NEW_SELECTION, premiumAmount: 4_500 });
    expect(await change()).toEqual({ ok: true });
    expect(fake.history).toEqual([]);
  });
});

describe("describeReplacedChoice", () => {
  it("never keeps the age, and fits in the database column", () => {
    const choice = { selection: { age: 41, paymentYears: 10 }, premiumAmount: 2 };
    expect(
      describeReplacedChoice(
        { selection: { age: 40, paymentYears: 12 }, premiumAmount: 1 },
        choice,
      ),
    ).toBe('Choice changed, before: 1 FCFA {"paymentYears":12}');
    expect(
      describeReplacedChoice({ selection: { a: "x".repeat(400) }, premiumAmount: 1 }, choice),
    ).toHaveLength(255);
  });
});
