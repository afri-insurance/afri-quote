/** A statement the customer must accept before signing. */
export interface SignatureConsent {
  id: string;
  text: string;
  /** Words of the text that open the general terms, if any. */
  generalTermsLink?: string;
}

/**
 * Version of the texts below. It will be saved with each signature
 * (step E4): change it whenever a text changes.
 */
export const SIGNATURE_CONSENTS_VERSION = "2026-12-draft-1";

/**
 * PROVISIONAL wording, to be validated by the DCCM.
 * The general terms are a provisional file until the official one is provided.
 */
export const SIGNATURE_CONSENTS: readonly SignatureConsent[] = [
  {
    id: "ACCURACY",
    text: "Je certifie que les informations ci-dessus sont exactes et complètes. Toute fausse déclaration peut entraîner la nullité du contrat.",
  },
  {
    id: "GENERAL_TERMS",
    text: "J'ai pris connaissance des conditions générales du produit et je les accepte.",
    generalTermsLink: "conditions générales",
  },
  {
    id: "DATA_PROCESSING",
    text: "J'accepte que mes données personnelles soient utilisées par l'assureur pour la gestion de mon contrat.",
  },
];

/**
 * True only if the customer accepted every consent, each exactly once.
 * `accepted` comes from the browser: it is checked, never trusted.
 */
export function hasAcceptedAllConsents(accepted: unknown): boolean {
  if (!Array.isArray(accepted) || accepted.length !== SIGNATURE_CONSENTS.length) {
    return false;
  }
  const ids = new Set<unknown>(accepted);
  return (
    ids.size === accepted.length &&
    SIGNATURE_CONSENTS.every((consent) => ids.has(consent.id))
  );
}