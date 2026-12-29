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

/** Never replace a published file: add a new one with a new version. */
export interface GeneralTerms {
  /** Saved with each signature: it tells which document was accepted. */
  version: string;
  /** Path of the PDF in the "public" folder. */
  url: string;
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
  /** Counted from the day of the payment. */
  waitingPeriodMonths: number;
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
  /** Maximum number of insured children (0 if the product has none). */
  maxChildren: number;
  /** General terms the customer reads and accepts before signing. */
  generalTerms: GeneralTerms;
  /** Content and layout of the contract proposal (PDF read before signing). */
  contractProposal: ContractProposalConfig;
  /** Points the DCCM must confirm before going live. */
  toConfirm: readonly string[];
}