import type { RequestSignatureCodeResult } from "@/server/subscription/signature/request-signature-code";
import type { SignSubscriptionResult } from "@/server/subscription/signature/sign-subscription";

type RequestError = Extract<RequestSignatureCodeResult, { ok: false }>;

/**
 * Waiting time in words: under a minute in seconds, otherwise in minutes
 * rounded up. 40 -> "40 secondes", 60 -> "1 minute", 660 -> "11 minutes".
 */
export function formatWaitTime(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} seconde${seconds > 1 ? "s" : ""}`;
  }
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes > 1 ? "s" : ""}`;
}

const GENERIC_ERROR =
  "Une erreur est survenue. Merci de réessayer dans quelques instants.";

/** Message shown to the customer when the code could not be sent. */
export function signatureCodeErrorMessage(result: RequestError): string {
  switch (result.error) {
    case "CONSENTS_REQUIRED":
      return "Merci d'accepter tous les engagements avant de signer.";
    case "TOO_MANY_REQUESTS":
      return `Merci de patienter ${formatWaitTime(result.retryAfterSeconds)} avant de demander un nouveau code.`;
    case "SMS_FAILED":
      return "L'envoi du SMS a échoué. Merci de réessayer dans quelques instants.";
    case "INVALID_DATA":
      return "Votre dossier est incomplet. Merci de vérifier vos informations.";
    default:
      return GENERIC_ERROR;
  }
}

type SignError = Extract<SignSubscriptionResult, { ok: false }>;

/** Message shown to the customer when the signature failed. */
export function signatureErrorMessage(result: SignError): string {
  switch (result.error) {
    case "WRONG_CODE":
      return result.attemptsLeft > 0
        ? `Code incorrect. Il vous reste ${result.attemptsLeft} essai${result.attemptsLeft > 1 ? "s" : ""}.`
        : "Code incorrect. Merci de demander un nouveau code.";
    case "INVALID_FORMAT":
      return "Le code contient 6 chiffres.";
    case "EXPIRED":
      return "Ce code a expiré. Merci de demander un nouveau code.";
    case "LOCKED":
      return "Trop d'essais. Merci de demander un nouveau code.";
    case "NO_CODE":
    case "USED":
      return "Merci de demander un nouveau code de signature.";
    case "CONSENTS_REQUIRED":
      return "Merci d'accepter tous les engagements avant de signer.";
    case "INVALID_DATA":
      return "Votre dossier est incomplet. Merci de vérifier vos informations.";
    default:
      return GENERIC_ERROR;
  }
}