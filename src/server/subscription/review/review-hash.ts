import { createHash } from "node:crypto";

import type { SubscriptionReview } from "./build-review";

/**
 * SHA-256 fingerprint of exactly what the customer reviews and signs.
 * Saved with the signature: if any signed value changed afterwards,
 * the fingerprint would no longer match.
 * Values are listed in a fixed order so the same review always gives
 * the same fingerprint.
 */
export function computeReviewHash(
  review: SubscriptionReview,
  consentsVersion: string,
): string {
  const signedContent = {
    subscriptionId: review.subscriptionId,
    productId: review.productId,
    productName: review.productName,
    selection: review.selection.map((line) => [line.label, line.value]),
    premiumAmount: review.premiumAmount,
    persons: review.persons.map((person) => [
      person.role,
      person.firstName,
      person.lastName,
      person.birthDate,
      person.birthPlace,
      person.phone,
      person.idDocumentNumber,
      person.taxId,
      person.address,
      person.occupation,
    ]),
    beneficiaries: review.beneficiaries.map((beneficiary) => [
      beneficiary.fullName,
      beneficiary.relationship,
      beneficiary.sharePercent,
    ]),
    documents: [
      review.documents.proposalVersion,
      review.documents.generalTermsVersion,
    ],
    consentsVersion,
  };
  return createHash("sha256").update(JSON.stringify(signedContent)).digest("hex");
}