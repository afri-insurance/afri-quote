import type { SelectionLine } from "../pricing/describe-selection";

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

/** Sections a contract proposal can print. */
export type ProposalSection =
  | "SUBSCRIBER"
  | "INSURED"
  | "BENEFICIARIES"
  | "PURPOSE"
  | "CONTRACT_LIFE"
  | "GUARANTEES"
  | "LEGAL";

/** One row of the table of guarantees. Amounts in FCFA. */
export interface ProposalGuarantee {
  label: string;
  /** Text and not an amount: it can be "par assuré", for instance. */
  capital: string;
  premium: number;
}

/** What depends on the choices of the customer. */
export interface ProposalContent {
  /** Capital of each insured person, ready to print. */
  capitalByRole: Partial<Record<InsuredRole, string>>;
  /** The sum of the premiums must be the premium of the subscription. */
  guarantees: ProposalGuarantee[];
}

export interface ContractProposalConfig {
  /** Saved with each signature: change it whenever the document changes. */
  version: string;
  title: string;
  /** Printed under the title and on every page: this is not the contract yet. */
  reservation: string;
  /** Sections printed, in this order. */
  sections: readonly ProposalSection[];
  /** What the contract is for, in one paragraph. */
  purpose: string;
  /** Titles that depend on the product. */
  labels: { beneficiaries: string; cover: string; premium: string; total: string };
  /** Counted from the day of the payment. Null: no waiting period. */
  waitingPeriodMonths: number | null;
  /** Dates, duration...: what does not depend on the customer. */
  contractLife: readonly SelectionLine[];
  legalNotices: readonly string[];
  /** Returns null if the selection is unknown. */
  describe: (selection: unknown) => ProposalContent | null;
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
  /**
   * Age used to price a selection, when the price depends on it: the
   * policyholder must have exactly this age.
   */
  pricedAge?: (selection: unknown) => number | null;
  /**
   * Role of the person who benefits from the contract and is not insured. The
   * benefit is paid to the school of this person: the customer names it, and it
   * is saved as the only beneficiary. Without this role, everyone is insured
   * and the customer names the beneficiaries.
   */
  beneficiaryRole?: InsuredRole;
  /** Maximum number of insured children (0 if the product has none). */
  maxChildren: number;
  /** Name of the amount paid online, beside the price. */
  premiumLabel: string;
  /** What the online payment is for, when it is not the whole premium. */
  paymentNotice?: string;
  /**
   * General terms the customer reads and accepts before signing: the name of
   * the PDF in "documents/general-terms", without its extension.
   * Saved with each signature. Never replace or delete a published file: add a
   * new one with a new version.
   */
  generalTermsVersion: string;
  /** Content and layout of the contract proposal (PDF read before signing). */
  contractProposal: ContractProposalConfig;
  /** Points the DCCM must confirm before going live. */
  toConfirm: readonly string[];
}