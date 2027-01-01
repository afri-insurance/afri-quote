import {
  validateBeneficiaries,
  validateSchool,
  type Beneficiary,
  type BeneficiaryError,
} from "./beneficiaries/validate-beneficiaries";
import { getAgeRules } from "./persons/age-rules";
import { getRequiredRoles } from "./persons/required-roles";
import {
  validatePersons,
  type CleanPerson,
  type PersonError,
} from "./persons/validate-persons";
import type { ProductConfig } from "./products/types";
import { canTransition, type SubscriptionStatus } from "./statuses";

/** Statuses in which the insured persons can still be changed. */
const EDITABLE_STATUSES: readonly SubscriptionStatus[] = [
  "DRAFT",
  "DETAILS_COMPLETED",
];

/** Longest id accepted (size of the database column). */
const MAX_ID_LENGTH = 191;

/** What this step needs to know about a subscription. */
export interface SubscriptionForPersons {
  productId: string;
  selection: unknown;
  status: SubscriptionStatus;
}

/** The persons and beneficiaries to save, and the status change that goes with them. */
export interface PersonsUpdate {
  subscriptionId: string;
  userId: string;
  persons: CleanPerson[];
  /** At least one. Only the school if the product has its own beneficiary (see beneficiaryRole). */
  beneficiaries: Beneficiary[];
  from: SubscriptionStatus;
  to: SubscriptionStatus;
}

/**
 * Where subscriptions and their persons are read and saved.
 * The real implementation uses the database (prisma-persons-store.ts).
 */
export interface PersonsStore {
  /** The subscription only if it belongs to this user, otherwise null. */
  findOwnedSubscription(
    subscriptionId: string,
    userId: string,
  ): Promise<SubscriptionForPersons | null>;
  /**
   * Replaces the persons and beneficiaries and sets the status, in one transaction.
   * Returns false if the status is no longer `from`.
   */
  replacePersons(update: PersonsUpdate): Promise<boolean>;
}

export interface SavePersonsDependencies {
  store: PersonsStore;
  getSignedInUserId: () => Promise<string | null>;
  findSubscribableProduct: (productId: unknown) => ProductConfig | null;
  today: () => Date;
}

export type SavePersonsResult =
  | { ok: true; status: SubscriptionStatus }
  | {
      ok: false;
      error:
        | "NOT_SIGNED_IN"
        | "NOT_FOUND"
        | "NOT_EDITABLE"
        | "PRODUCT_UNAVAILABLE"
        | "CONFLICT";
    }
  | {
      ok: false;
      error: "INVALID_DETAILS";
      errors: PersonError[];
      beneficiaryErrors: BeneficiaryError[];
    };

/**
 * Saves the insured persons and beneficiaries of a subscription and moves it to
 * DETAILS_COMPLETED. Only the owner can do it, and only before signing.
 */
export async function saveSubscriptionPersons(
  dependencies: SavePersonsDependencies,
  input: { subscriptionId: unknown; persons: unknown; beneficiaries: unknown },
): Promise<SavePersonsResult> {
  const userId = await dependencies.getSignedInUserId();
  if (!userId) {
    return { ok: false, error: "NOT_SIGNED_IN" };
  }

  const { subscriptionId } = input;
  if (
    typeof subscriptionId !== "string" ||
    subscriptionId.length === 0 ||
    subscriptionId.length > MAX_ID_LENGTH
  ) {
    return { ok: false, error: "NOT_FOUND" };
  }

  // Unknown and someone else's subscription get the same answer,
  // so nobody can find out which ids exist.
  const subscription = await dependencies.store.findOwnedSubscription(
    subscriptionId,
    userId,
  );
  if (subscription === null) {
    return { ok: false, error: "NOT_FOUND" };
  }

  if (!EDITABLE_STATUSES.includes(subscription.status)) {
    return { ok: false, error: "NOT_EDITABLE" };
  }

  const product = dependencies.findSubscribableProduct(subscription.productId);
  const requiredRoles = product
    ? getRequiredRoles(product.id, subscription.selection)
    : null;
  if (!product || !requiredRoles) {
    return { ok: false, error: "PRODUCT_UNAVAILABLE" };
  }

  const checked = validatePersons({
    rawPersons: input.persons,
    requiredRoles,
    ageRules: getAgeRules(product, subscription.selection),
    today: dependencies.today(),
  });
  const checkedBeneficiaries = product.beneficiaryRole
    ? validateSchool(input.beneficiaries)
    : validateBeneficiaries(input.beneficiaries);
  if (!checked.ok || !checkedBeneficiaries.ok) {
    return {
      ok: false,
      error: "INVALID_DETAILS",
      errors: checked.ok ? [] : checked.errors,
      beneficiaryErrors: checkedBeneficiaries.ok ? [] : checkedBeneficiaries.errors,
    };
  }

  // First save: DRAFT -> DETAILS_COMPLETED. Later edits keep the status.
  const to: SubscriptionStatus = "DETAILS_COMPLETED";
  if (subscription.status !== to && !canTransition(subscription.status, to)) {
    return { ok: false, error: "NOT_EDITABLE" };
  }

  const saved = await dependencies.store.replacePersons({
    subscriptionId,
    userId,
    persons: checked.persons,
    beneficiaries: checkedBeneficiaries.beneficiaries,
    from: subscription.status,
    to,
  });
  if (!saved) {
    return { ok: false, error: "CONFLICT" };
  }

  return { ok: true, status: to };
}