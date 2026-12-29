import { describe, expect, it } from "vitest";

import { HEMLE } from "@/server/subscription/products/hemle";
import {
  saveSubscriptionPersons,
  type PersonsUpdate,
  type SubscriptionForPersons,
} from "@/server/subscription/save-persons";

const OPEN_HEMLE = { ...HEMLE, onlineSubscriptionEnabled: true };
const TODAY = new Date(Date.UTC(2026, 11, 15));

const POLICYHOLDER = {
  role: "POLICYHOLDER",
  firstName: "Aïcha",
  lastName: "Ngono",
  birthDate: "1986-03-12",
  birthPlace: "Douala",
  phone: "690123456",
  idDocumentNumber: "AB123456",
  address: "Rue 12, Akwa, Douala",
  occupation: "Commerçante",
};

const BENEFICIARY = { fullName: "Marie Ngono", relationship: "Mère", sharePercent: "100" };

/** Subscription "sub-1" belongs to "owner"; the session user is chosen per test. */
function createFake(options: {
  signedInUserId: string | null;
  status?: SubscriptionForPersons["status"];
  simulateConflict?: boolean;
}) {
  const updates: PersonsUpdate[] = [];
  const subscription: SubscriptionForPersons = {
    productId: "hemle",
    selection: { formula: "CAPI", option: "ESSENTIEL", withChild: false },
    status: options.status ?? "DRAFT",
  };

  return {
    updates,
    dependencies: {
      getSignedInUserId: async () => options.signedInUserId,
      findSubscribableProduct: (id: unknown) => (id === "hemle" ? OPEN_HEMLE : null),
      today: () => TODAY,
      store: {
        async findOwnedSubscription(subscriptionId: string, userId: string) {
          return subscriptionId === "sub-1" && userId === "owner" ? subscription : null;
        },
        async replacePersons(update: PersonsUpdate) {
          if (options.simulateConflict) return false;
          updates.push(update);
          return true;
        },
      },
    },
  };
}

describe("saveSubscriptionPersons", () => {
  it("saves the persons and moves a draft to DETAILS_COMPLETED", async () => {
    const fake = createFake({ signedInUserId: "owner" });

    const result = await saveSubscriptionPersons(fake.dependencies, {
      subscriptionId: "sub-1",
      persons: [POLICYHOLDER],
      beneficiaries: [BENEFICIARY],
    });

    expect(result).toEqual({ ok: true, status: "DETAILS_COMPLETED" });
    expect(fake.updates[0]).toMatchObject({
      subscriptionId: "sub-1",
      userId: "owner",
      from: "DRAFT",
      to: "DETAILS_COMPLETED",
    });
    expect(fake.updates[0]?.persons[0]?.phone).toBe("+237690123456");
  });

  it("saves the beneficiaries with the persons", async () => {
    const fake = createFake({ signedInUserId: "owner" });

    await saveSubscriptionPersons(fake.dependencies, {
      subscriptionId: "sub-1",
      persons: [POLICYHOLDER],
      beneficiaries: [BENEFICIARY],
    });

    expect(fake.updates[0]?.beneficiaries).toEqual([{ ...BENEFICIARY, sharePercent: 100 }]);
  });

  it("lets the owner correct the persons before signing", async () => {
    const fake = createFake({ signedInUserId: "owner", status: "DETAILS_COMPLETED" });

    const result = await saveSubscriptionPersons(fake.dependencies, {
      subscriptionId: "sub-1",
      persons: [POLICYHOLDER],
      beneficiaries: [BENEFICIARY],
    });

    expect(result).toEqual({ ok: true, status: "DETAILS_COMPLETED" });
    expect(fake.updates[0]).toMatchObject({ from: "DETAILS_COMPLETED", to: "DETAILS_COMPLETED" });
  });

  it("refuses a customer who is not signed in", async () => {
    const fake = createFake({ signedInUserId: null });

    const result = await saveSubscriptionPersons(fake.dependencies, {
      subscriptionId: "sub-1",
      persons: [POLICYHOLDER],
      beneficiaries: [BENEFICIARY],
    });

    expect(result).toEqual({ ok: false, error: "NOT_SIGNED_IN" });
    expect(fake.updates).toHaveLength(0);
  });

  it("answers NOT_FOUND for someone else's subscription (no data leak)", async () => {
    const fake = createFake({ signedInUserId: "intruder" });

    const result = await saveSubscriptionPersons(fake.dependencies, {
      subscriptionId: "sub-1",
      persons: [POLICYHOLDER],
      beneficiaries: [BENEFICIARY],
    });

    expect(result).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(fake.updates).toHaveLength(0);
  });

  it.each([42, "", "x".repeat(192), undefined])(
    "answers NOT_FOUND for an invalid id: %s",
    async (subscriptionId) => {
      const fake = createFake({ signedInUserId: "owner" });

      const result = await saveSubscriptionPersons(fake.dependencies, {
        subscriptionId,
        persons: [POLICYHOLDER],
        beneficiaries: [BENEFICIARY],
      });

      expect(result).toEqual({ ok: false, error: "NOT_FOUND" });
    },
  );

  it.each(["SIGNED", "PAYMENT_PENDING", "PAID", "CONTRACT_ISSUED", "CANCELLED"] as const)(
    "refuses changes once the subscription is %s",
    async (status) => {
      const fake = createFake({ signedInUserId: "owner", status });

      const result = await saveSubscriptionPersons(fake.dependencies, {
        subscriptionId: "sub-1",
        persons: [POLICYHOLDER],
        beneficiaries: [BENEFICIARY],
      });

      expect(result).toEqual({ ok: false, error: "NOT_EDITABLE" });
      expect(fake.updates).toHaveLength(0);
    },
  );

  it("returns the form errors and saves nothing", async () => {
    const fake = createFake({ signedInUserId: "owner" });

    const result = await saveSubscriptionPersons(fake.dependencies, {
      subscriptionId: "sub-1",
      persons: [{ ...POLICYHOLDER, birthDate: "1950-01-01" }],
      beneficiaries: [{ ...BENEFICIARY, sharePercent: "90" }],
    });

    expect(result).toEqual({
      ok: false,
      error: "INVALID_DETAILS",
      errors: [{ role: "POLICYHOLDER", field: "birthDate", code: "AGE_OUT_OF_RANGE" }],
      beneficiaryErrors: [{ index: null, field: null, code: "SHARES_NOT_100" }],
    });
    expect(fake.updates).toHaveLength(0);
  });

  it("refuses to save without a beneficiary", async () => {
    const fake = createFake({ signedInUserId: "owner" });

    const result = await saveSubscriptionPersons(fake.dependencies, {
      subscriptionId: "sub-1",
      persons: [POLICYHOLDER],
      beneficiaries: [],
    });

    expect(result).toMatchObject({
      error: "INVALID_DETAILS",
      beneficiaryErrors: [{ code: "NO_BENEFICIARY" }],
    });
    expect(fake.updates).toHaveLength(0);
  });

  it("reports a conflict when the status changed meanwhile", async () => {
    const fake = createFake({ signedInUserId: "owner", simulateConflict: true });

    const result = await saveSubscriptionPersons(fake.dependencies, {
      subscriptionId: "sub-1",
      persons: [POLICYHOLDER],
      beneficiaries: [BENEFICIARY],
    });

    expect(result).toEqual({ ok: false, error: "CONFLICT" });
  });
});