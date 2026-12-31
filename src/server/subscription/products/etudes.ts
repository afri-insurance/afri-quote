import { ETUDE_ENFANT_AGE_MAX, ETUDE_ENFANT_AGE_MIN } from "@/lib/etudes/etude-enfant-bareme";

import { ETUDES_CONTRACT_PROPOSAL, ETUDES_PAYMENT_NOTICE } from "./etudes-contract-proposal";
import { readEtudesSelection } from "./etudes-selection";
import type { ProductConfig } from "./types";

/**
 * Afrikids Etudes: education annuity.
 * The parent or guardian is insured; the child only receives the annuity.
 * Sources: official product sheets, and the rate table for the ages.
 */
export const ETUDES: ProductConfig = {
  id: "etudes",
  name: "Afrikids Etudes",
  company: "AFRILIFE",
  onlineSubscriptionEnabled: false,
  ageRules: {
    POLICYHOLDER: { min: ETUDE_ENFANT_AGE_MIN, max: ETUDE_ENFANT_AGE_MAX },
    CHILD: { min: 0, max: 20 },
  },
  pricedAge: (selection) => readEtudesSelection(selection)?.selection.age ?? null,
  beneficiaryRole: "CHILD",
  maxChildren: 1,
  premiumLabel: "Première cotisation mensuelle",
  paymentNotice: ETUDES_PAYMENT_NOTICE,
  // Decision of the DCCM: those of Hemlé, for now.
  generalTermsVersion: "hemle-cg-1",
  contractProposal: ETUDES_CONTRACT_PROPOSAL,
  toConfirm: [
    "General terms: those of Hemlé for now. They describe a lump sum, and premiums paid once or yearly (article 18), not an annuity with monthly contributions",
    "Contract proposal: the whole text is provisional",
    "Next monthly contributions: how they are collected (the website only collects the first one)",
    "Insured, child and school: what to save, and who receives the annuity (the school is not asked yet)",
    "Age of the parent: 18 to 65 in the product sheets, 20 to 60 in the rate table (used here)",
    "Age used by the rate table: completed years on the day of the subscription is an assumption",
    "Other annuities than 1 000 000 FCFA: amounts offered, and rounding of the contribution",
    "Waiting period: none, since the sheets say that the cover starts with the payment",
  ],
};
