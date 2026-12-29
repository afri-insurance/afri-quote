import { describe, expect, it } from "vitest";

import type { SubscriptionPageData } from "@/server/subscription/load-subscription-page";
import { HEMLE } from "@/server/subscription/products/hemle";
import {
  buildSubscriptionReview,
  maskCameroonMobile,
} from "@/server/subscription/review/build-review";

const HOLDER = {
  role: "POLICYHOLDER",
  firstName: "Awa",
  lastName: "Mballa",
  birthDate: "1990-05-12",
  birthPlace: "Douala",
  phone: "+237690123456",
  idDocumentNumber: "123456789",
  taxId: "P0123456",
  address: "Rue 12, Akwa, Douala",
  occupation: "Commerçante",
};

const PARENT = {
  role: "PARENT",
  firstName: "Marie",
  lastName: "Ngono",
  birthDate: "1960-02-01",
  birthPlace: "Douala",
  phone: null,
  idDocumentNumber: null,
  taxId: null,
  address: null,
  occupation: null,
};

function subscription(
  overrides: Partial<SubscriptionPageData> = {},
): SubscriptionPageData {
  return {
    id: "sub_1",
    productId: "hemle",
    selection: { formula: "DUO_PARENT", option: "CONFORT", withChild: false },
    premiumAmount: 50000,
    status: "DETAILS_COMPLETED",
    // Saved in the "wrong" order on purpose: the review sorts them.
    persons: [PARENT, HOLDER],
    beneficiaries: [{ fullName: "Marie Ngono", relationship: "Mère", sharePercent: 100 }],
    customerEmail: "client@example.com",
    ...overrides,
  };
}

describe("buildSubscriptionReview", () => {
  it("builds the review of a subscription ready to sign", () => {
    const result = buildSubscriptionReview(subscription(), HEMLE);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.review.productName).toBe("Afri Hemlé");
    expect(result.review.premiumAmount).toBe(50000);
    expect(result.review.selection).toHaveLength(4);
    expect(result.review.persons.map((person) => person.role)).toEqual([
      "POLICYHOLDER",
      "PARENT",
    ]);
    expect(result.review.signaturePhoneMasked).toBe("+237 6•• •• •• 56");
  });

  it.each(["DRAFT", "SIGNED", "PAYMENT_PENDING", "PAID", "CONTRACT_ISSUED", "CANCELLED"] as const)(
    "refuses a subscription in status %s",
    (status) => {
      expect(buildSubscriptionReview(subscription({ status }), HEMLE)).toEqual({
        ok: false,
        error: "NOT_READY",
      });
    },
  );

  it.each([
    ["no product", subscription(), null],
    ["another product", subscription({ productId: "voyage" }), HEMLE],
    ["an unknown selection", subscription({ selection: { formula: "GOLD" } }), HEMLE],
    ["an unknown role", subscription({ persons: [HOLDER, { ...PARENT, role: "COUSIN" }] }), HEMLE],
    ["a person missing", subscription({ persons: [HOLDER] }), HEMLE],
    ["a person not covered", subscription({ persons: [HOLDER, PARENT, { ...PARENT, role: "SPOUSE" }] }), HEMLE],
    ["no birth place", subscription({ persons: [HOLDER, { ...PARENT, birthPlace: null }] }), HEMLE],
    ["no beneficiary", subscription({ beneficiaries: [] }), HEMLE],
    [
      "shares that do not make 100 %",
      subscription({
        beneficiaries: [{ fullName: "Marie Ngono", relationship: "Mère", sharePercent: 60 }],
      }),
      HEMLE,
    ],
    ["no address", subscription({ persons: [{ ...HOLDER, address: null }, PARENT] }), HEMLE],
    ["no occupation", subscription({ persons: [{ ...HOLDER, occupation: null }, PARENT] }), HEMLE],
    ["no policyholder phone", subscription({ persons: [{ ...HOLDER, phone: null }, PARENT] }), HEMLE],
  ])("refuses %s", (_label, data, product) => {
    expect(buildSubscriptionReview(data, product)).toEqual({
      ok: false,
      error: "INVALID_DATA",
    });
  });
});

describe("maskCameroonMobile", () => {
  it("keeps only the last two digits", () => {
    expect(maskCameroonMobile("+237677889912")).toBe("+237 6•• •• •• 12");
  });

  it.each(["690123456", "+33612345678", "+2376901234"])(
    "returns null for %s",
    (phone) => {
      expect(maskCameroonMobile(phone)).toBeNull();
    },
  );
});