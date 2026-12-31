import {
  sharesAreComplete,
  type Beneficiary,
} from "../beneficiaries/validate-beneficiaries";
import type { SubscriptionPageData } from "../load-subscription-page";
import { ageOn } from "../persons/field-rules";
import { getRequiredRoles } from "../persons/required-roles";
import {
  describeSelection,
  type SelectionLine,
} from "../pricing/describe-selection";
import {
  INSURED_ROLES,
  type InsuredRole,
  type ProductConfig,
} from "../products/types";

/** A person as shown on the review page. */
export interface ReviewPerson {
  role: InsuredRole;
  firstName: string;
  lastName: string;
  /** "YYYY-MM-DD". */
  birthDate: string;
  birthPlace: string;
  /** Policyholder only. */
  phone: string | null;
  /** Policyholder only. */
  idDocumentNumber: string | null;
  /** NIU. Policyholder only, null if not given. */
  taxId: string | null;
  /** Policyholder only. */
  address: string | null;
  /** Policyholder only. */
  occupation: string | null;
}

/** Everything the customer reviews, and signs, before paying. */
export interface SubscriptionReview {
  subscriptionId: string;
  productId: string;
  productName: string;
  selection: SelectionLine[];
  /** Amount paid online in FCFA, computed by the server. */
  premiumAmount: number;
  /** Policyholder first, then spouse, parent and children. */
  persons: ReviewPerson[];
  /** At least one, or none if the product has its own beneficiary (see beneficiaryRole). */
  beneficiaries: Beneficiary[];
  /** Versions of the documents the customer can read before signing. */
  documents: { proposalVersion: string; generalTermsVersion: string };
  /** Phone that receives the signature code, last two digits only. */
  signaturePhoneMasked: string;
}

export type BuildReviewError = "NOT_READY" | "INVALID_DATA";

export type BuildReviewResult =
  | { ok: true; review: SubscriptionReview }
  | { ok: false; error: BuildReviewError };

const INVALID_DATA: BuildReviewResult = { ok: false, error: "INVALID_DATA" };

function isInsuredRole(value: string): value is InsuredRole {
  return (INSURED_ROLES as readonly string[]).includes(value);
}

function roleOrder(role: InsuredRole): number {
  return INSURED_ROLES.indexOf(role);
}

/** "+237690123456" -> "+237 6•• •• •• 56". Null if not a Cameroon mobile. */
export function maskCameroonMobile(phone: string): string | null {
  const match = /^\+2376\d{6}(\d{2})$/.exec(phone);
  return match ? `+237 6•• •• •• ${match[1]}` : null;
}

/**
 * Builds the review the customer signs.
 * Pure function: the caller loads the subscription (ownership checked)
 * and the product.
 */
export function buildSubscriptionReview(
  subscription: SubscriptionPageData,
  product: ProductConfig | null,
  today: Date = new Date(),
): BuildReviewResult {
  // Only a subscription whose persons are saved can be reviewed and signed.
  if (subscription.status !== "DETAILS_COMPLETED") {
    return { ok: false, error: "NOT_READY" };
  }
  if (product === null || product.id !== subscription.productId) {
    return INVALID_DATA;
  }

  const selection = describeSelection(
    subscription.productId,
    subscription.selection,
  );
  const requiredRoles = getRequiredRoles(
    subscription.productId,
    subscription.selection,
  );
  if (selection === null || requiredRoles === null) {
    return INVALID_DATA;
  }

  const persons: ReviewPerson[] = [];
  for (const person of subscription.persons) {
    // No birth place: saved before it was asked, the customer must add it.
    if (!isInsuredRole(person.role) || person.birthPlace === null) {
      return INVALID_DATA;
    }
    persons.push({ ...person, role: person.role, birthPlace: person.birthPlace });
  }
  persons.sort((a, b) => roleOrder(a.role) - roleOrder(b.role));

  // The saved persons must be exactly those covered by the formula.
  const savedRoles = persons.map((person) => person.role).join(",");
  const expectedRoles = [...requiredRoles]
    .sort((a, b) => roleOrder(a) - roleOrder(b))
    .join(",");
  if (savedRoles !== expectedRoles) {
    return INVALID_DATA;
  }

  // None: saved before a beneficiary was required, the customer must name one.
  const { beneficiaries } = subscription;
  if (
    !product.beneficiaryRole &&
    !sharesAreComplete(beneficiaries.map((line) => line.sharePercent))
  ) {
    return INVALID_DATA;
  }

  const holder = persons[0];
  // Saved before they were asked: the customer must add them.
  if (holder.address === null || holder.occupation === null) {
    return INVALID_DATA;
  }
  // The quote was changed for another age, or a birthday passed: the price of
  // the quote would be wrong.
  const pricedAge = product.pricedAge?.(subscription.selection) ?? null;
  if (pricedAge !== null && ageOn(new Date(holder.birthDate), today) !== pricedAge) {
    return INVALID_DATA;
  }
  const signaturePhoneMasked =
    holder.role === "POLICYHOLDER" && holder.phone !== null
      ? maskCameroonMobile(holder.phone)
      : null;
  if (signaturePhoneMasked === null) {
    return INVALID_DATA;
  }

  return {
    ok: true,
    review: {
      subscriptionId: subscription.id,
      productId: product.id,
      productName: product.name,
      selection,
      premiumAmount: subscription.premiumAmount,
      persons,
      beneficiaries,
      documents: {
        proposalVersion: product.contractProposal.version,
        generalTermsVersion: product.generalTermsVersion,
      },
      signaturePhoneMasked,
    },
  };
}