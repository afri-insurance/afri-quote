import { describe, expect, it } from "vitest";

import type { SubscriptionReview } from "@/server/subscription/review/build-review";
import { computeReviewHash } from "@/server/subscription/review/review-hash";

const REVIEW: SubscriptionReview = {
  subscriptionId: "sub-1",
  productId: "hemle",
  productName: "Afri Hemlé",
  selection: [{ label: "Formule", value: "Capi" }],
  premiumAmount: 4500,
  persons: [
    {
      role: "POLICYHOLDER",
      firstName: "Awa",
      lastName: "Mballa",
      birthDate: "1990-05-12",
      birthPlace: "Douala",
      phone: "+237690123456",
      idDocumentNumber: "AB12345",
      taxId: "P0123456",
      address: "Rue 12, Akwa, Douala",
      occupation: "Commerçante",
    },
  ],
  beneficiaries: [{ fullName: "Marie Mballa", relationship: "Mère", sharePercent: 100 }],
  documents: { proposalVersion: "proposal-1", generalTermsVersion: "terms-1" },
  signaturePhoneMasked: "+237 6•• •• •• 56",
};

describe("computeReviewHash", () => {
  it("gives a 64-character fingerprint, always the same for the same review", () => {
    const hash = computeReviewHash(REVIEW, "v1");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(computeReviewHash(structuredClone(REVIEW), "v1")).toBe(hash);
  });

  it.each([
    ["the premium", { ...REVIEW, premiumAmount: 4501 }],
    ["a name", { ...REVIEW, persons: [{ ...REVIEW.persons[0], lastName: "Mbala" }] }],
    ["the birth place", { ...REVIEW, persons: [{ ...REVIEW.persons[0], birthPlace: "Yaoundé" }] }],
    ["the address", { ...REVIEW, persons: [{ ...REVIEW.persons[0], address: "Bonapriso" }] }],
    ["the occupation", { ...REVIEW, persons: [{ ...REVIEW.persons[0], occupation: "Juriste" }] }],
    ["the NIU", { ...REVIEW, persons: [{ ...REVIEW.persons[0], taxId: null }] }],
    ["a beneficiary", { ...REVIEW, beneficiaries: [] }],
    ["the ID number", { ...REVIEW, persons: [{ ...REVIEW.persons[0], idDocumentNumber: "AB12346" }] }],
    [
      "the contract proposal",
      { ...REVIEW, documents: { ...REVIEW.documents, proposalVersion: "proposal-2" } },
    ],
    [
      "the general terms",
      { ...REVIEW, documents: { ...REVIEW.documents, generalTermsVersion: "terms-2" } },
    ],
    ["the formula", { ...REVIEW, selection: [{ label: "Formule", value: "Couple" }] }],
  ])("changes when %s changes", (_label, changed) => {
    expect(computeReviewHash(changed, "v1")).not.toBe(computeReviewHash(REVIEW, "v1"));
  });

  it("changes when the consent texts change", () => {
    expect(computeReviewHash(REVIEW, "v2")).not.toBe(computeReviewHash(REVIEW, "v1"));
  });
});