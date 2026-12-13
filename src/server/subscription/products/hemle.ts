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
  generalTermsVersion: null,
  toConfirm: [
    "Maximum number of children (6 is a provisional value)",
    "Minimum age of spouse and parent (18 is a provisional value)",
    "Beneficiaries: maximum number, percentage shares, data to collect",
    "Contract start date",
    "General terms to be provided",
  ],
};