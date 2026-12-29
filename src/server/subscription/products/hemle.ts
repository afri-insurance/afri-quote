import { HEMLE_CONTRACT_PROPOSAL } from "./hemle-contract-proposal";
import type { ProductConfig } from "./types";

/**
 * Afri Hemlé.
 * Sources: AFRI HEMLE sales sheet and "version finale et unique" sheet.
 * Maximum ages: general terms, article 5 (65 at most when subscribing).
 */
export const HEMLE: ProductConfig = {
  id: "hemle",
  name: "Afri Hemlé",
  company: "AFRILIFE",
  onlineSubscriptionEnabled: false,
  ageRules: {
    POLICYHOLDER: { min: 18, max: 65 },
    SPOUSE: { min: 18, max: 65 },
    PARENT: { min: 18, max: 65 },
    CHILD: { min: 12, max: 25 },
  },
  maxChildren: 6,
  // Provisional file: the official one will be provided by the DCCM.
  generalTermsVersion: "hemle-cg-provisoire-1",
  contractProposal: HEMLE_CONTRACT_PROPOSAL,
  toConfirm: [
    "Maximum number of children (6 is a provisional value)",
    "Minimum age of spouse and parent (18 is a provisional value)",
    "General terms: replace the provisional file by the official one",
    "Contract proposal: wording of the legal notices",
    "Cover ends with the year of the 65th birthday, but 65 is accepted when subscribing",
  ],
};