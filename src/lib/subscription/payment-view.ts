import { getS3pErrorMessage, PAYMENT_NOT_STARTED_MESSAGE } from "@/lib/errorCode";
import type {
  CheckPaymentResult,
  PaymentState,
} from "@/server/subscription/payment/check-payment";
import type { PaymentChannel } from "@/server/subscription/payment/payment-rules";
import type { StartPaymentResult } from "@/server/subscription/payment/start-payment";
import type { SubscriptionStatus } from "@/server/subscription/statuses";

type StartPaymentError = Extract<StartPaymentResult, { ok: false }>["error"];

/** Payment state when the page opens. */
export type InitialPaymentState = Extract<PaymentState, "NOT_STARTED" | "PENDING" | "PAID">;

export const PAYMENT_CHANNEL_OPTIONS: readonly { value: PaymentChannel; label: string }[] = [
  { value: "om", label: "Orange Money" },
  { value: "momo", label: "MTN Mobile Money" },
];

/** Payment state for a subscription status, or null if it cannot be paid (yet). */
export function initialPaymentState(status: SubscriptionStatus): InitialPaymentState | null {
  switch (status) {
    case "SIGNED":
      return "NOT_STARTED";
    case "PAYMENT_PENDING":
      return "PENDING";
    case "PAID":
    case "CONTRACT_ISSUED":
      return "PAID";
    default:
      return null;
  }
}

/** True while the page must keep asking the server. No answer yet counts as waiting. */
export function shouldKeepChecking(result: CheckPaymentResult | undefined): boolean {
  return result === undefined || (result.ok && result.state === "PENDING");
}

/**
 * True when a payment may already exist: the page must follow it
 * instead of offering to pay again.
 */
export function mayAlreadyBePaying(error: StartPaymentError): boolean {
  return error === "PAYMENT_IN_PROGRESS" || error === "CONFLICT";
}

/** Why a payment failed, as on the travel site. Without a known code, the message stays general. */
export function failedPaymentMessage(errorCode: number | null): string {
  return `${getS3pErrorMessage(errorCode, "Le paiement n'a pas abouti.")} Vous pouvez réessayer.`;
}

/** Message shown to the customer when the payment could not start. */
export function startPaymentErrorMessage(error: StartPaymentError): string {
  switch (error) {
    case "INVALID_CHANNEL":
      return "Merci de choisir Orange Money ou MTN Mobile Money.";
    case "INVALID_PHONE":
      return "Merci d'indiquer un numéro de mobile camerounais valide (ex. 6 90 12 34 56).";
    case "PRODUCT_UNAVAILABLE":
      return "La souscription en ligne de ce produit est fermée pour le moment.";
    case "INVALID_DATA":
      return "Votre dossier est incomplet. Merci de nous contacter.";
    case "PROVIDER_UNAVAILABLE":
      return PAYMENT_NOT_STARTED_MESSAGE;
    default:
      return "Une erreur est survenue. Merci de réessayer dans quelques instants.";
  }
}
