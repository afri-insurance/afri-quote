import { HEMLE_CONTRACT_PROPOSAL } from "./hemle-contract-proposal";
import type { ProductConfig } from "./types";

/**
 * Afri Hemlé.
 * Sources: AFRI HEMLE sales sheet and "version finale et unique" sheet.
 */
export const HEMLE: ProductConfig = {
  id: "hemle",
  name: "Afri Hemlé",
  company: "AFRILIFE",
  onlineSubscriptionEnabled: false,
  ageRules: {
    POLICYHOLDER: { min: 18, max: 64 },
    SPOUSE: { min: 18, max: 64 },
    PARENT: { min: 18, max: 70 },
    CHILD: { min: 12, max: 25 },
  },
  maxChildren: 6,
  // Provisional file: the official one will be provided by the DCCM.
  generalTerms: {
    version: "hemle-cg-provisoire-1",
    url: "/documents/hemle/conditions-generales-provisoire-1.pdf",
  },
  contractProposal: HEMLE_CONTRACT_PROPOSAL,
  toConfirm: [
    "Maximum number of children (6 is a provisional value)",
    "Minimum age of spouse and parent (18 is a provisional value)",
    "Beneficiaries: maximum number, percentage shares, data to collect",
    "Contract start date",
    "General terms: replace the provisional file by the official one",
    "Contract proposal: official model, duration, deductible, legal notices",
  ],
};