/**
 * Description of a product for online subscription.
 *
 * Each product has its own configuration file.
 * The rest of the code reads these configurations instead of hard-coding rules.
 */

/** Group company that carries the product (Mercure Vie or Non-Vie). */
export type Company = "AFRILIFE" | "AFRI_INSURANCE";

/** Roles of a person in the contract (also checked by the database). */
export const INSURED_ROLES = [
  "POLICYHOLDER",
  "SPOUSE",
  "PARENT",
  "CHILD",
] as const;

/** Role of a person in the contract. */
export type InsuredRole = (typeof INSURED_ROLES)[number];

/** Ages allowed at subscription, bounds included. */
export interface AgeRange {
  min: number;
  max: number;
}

export interface ProductConfig {
  /** Technical identifier, lowercase, no spaces. */
  id: string;
  /** Name shown to customers. */
  name: string;
  company: Company;
  /**
   * Safety switch: while it is false, no subscription can be started
   * for this product.
   */
  onlineSubscriptionEnabled: boolean;
  /** Allowed ages, by role. A missing role is not accepted. */
  ageRules: Partial<Record<InsuredRole, AgeRange>>;
  /** Maximum number of insured children (0 if the product has none). */
  maxChildren: number;
  /** Version of the general terms in force, null if not provided yet. */
  generalTermsVersion: string | null;
  /** Points the DCCM must confirm before going live. */
  toConfirm: readonly string[];
}