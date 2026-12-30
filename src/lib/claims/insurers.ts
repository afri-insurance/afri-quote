/** Insurance companies offered for the other driver, in the order shown. */
export const ADVERSE_INSURERS = [
  "ACTIVA Assurances",
  "AFG Assurances",
  "Afri Insurance",
  "Assurances & Réassurance Africaines (AREA)",
  "Assurances Générales du Cameroun (AGC)",
  "AXA Cameroun",
  "Belife General",
  "Chanas Assurances",
  "Compagnie Professionnelle d'Assurances (CPA)",
  "GMC Assurances",
  "LD Assurances",
  "NSIA Assurances Cameroun",
  "Pro Assur",
  "Royal Onyx Insurance",
  "Sanlam Allianz Cameroun Assurances",
  "SAAR Assurances",
  "SUNU Assurances IARD Cameroun",
  "Zenithe Insurance",
  "Autre",
  "Non assuré / je ne sais pas",
] as const;

/** The text itself is saved: it is shown as is in the PDF and in the email. */
export const ADVERSE_INSURER_OPTIONS = ADVERSE_INSURERS.map((name) => ({
  value: name,
  label: name,
}));
