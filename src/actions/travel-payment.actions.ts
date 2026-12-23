"use server";

import { cookies } from "next/headers";
import { after } from "next/server";

import { EVO_QUOTE_SESSION_COOKIE } from "@/lib/constants/cookies";
import { getS3pErrorMessage } from "@/lib/errorCode";
import { actionFail, actionOk } from "@/lib/http/action-result";
import { peekTravelQuoteSession } from "@/lib/server/travel-quote-cache";
import { readTravelQuoteOffer } from "@/lib/travel/evo-quote-response";
import { generatePaymentTrid } from "@/lib/utils";
import { describeError } from "@/server/travel/describe-error";
import { findLatestTravelOrderId } from "@/server/travel/prisma-travel-order-process-store";
import { prismaTravelOrderStore } from "@/server/travel/prisma-travel-order-store";
import { advanceTravelOrder, notifyTravelOrder } from "@/server/travel/process-travel-order";
import { collectTravelPayment } from "@/server/travel/smobilpay-travel-collector";
import {
  startTravelPayment,
  type StartTravelPaymentInput,
  type StartTravelPaymentResult,
} from "@/server/travel/start-travel-payment";
import { travelOrderDependencies } from "@/server/travel/travel-order-service";
import type { ActionResult } from "@/types/action-result";
import type { TravelPaymentProgress } from "@/types/travel-payment";

type StartPaymentError = Extract<StartTravelPaymentResult, { ok: false }>["error"];

/** Messages shown to the customer. */
const ERROR_MESSAGES: Record<StartPaymentError, string> = {
  INVALID_CHANNEL: "Choisissez Orange Money ou MTN Mobile Money.",
  INVALID_PHONE: "Le numéro de paiement est invalide. Exemple : 6XX XXX XXX.",
  INVALID_DATA:
    "Certaines informations sont invalides. Revenez à l'étape « Vos détails ».",
  QUOTE_EXPIRED:
    "Votre devis n'est plus valable. Aucun paiement n'a été effectué. Relancez une cotation.",
  PRICE_CHANGED:
    "Le prix affiché n'est plus à jour. Aucun paiement n'a été effectué. Relancez une cotation.",
  ALREADY_ORDERED:
    "Une demande de paiement existe déjà pour ce devis. Ne payez pas une deuxième fois.",
  PROVIDER_UNAVAILABLE:
    "Le paiement n'a pas pu être lancé et rien n'a été débité. Vérifiez le numéro et le réseau choisis, puis réessayez.",
};

async function getSavedQuote() {
  const sessionId = (await cookies()).get(EVO_QUOTE_SESSION_COOKIE)?.value;
  return sessionId ? peekTravelQuoteSession(sessionId) : null;
}

/** Saves the travel order, then asks the customer's phone for the payment. */
export async function startTravelPaymentAction(
  input: StartTravelPaymentInput,
): Promise<ActionResult<{ orderId: string }>> {
  try {
    const result = await startTravelPayment(
      {
        getSavedQuote,
        store: prismaTravelOrderStore,
        collect: collectTravelPayment,
        newOrderId: generatePaymentTrid,
        logError: (message) => console.error(message),
      },
      input,
    );
    return result.ok
      ? actionOk({ orderId: result.orderId })
      : actionFail(result.error, ERROR_MESSAGES[result.error]);
  } catch (error) {
    // Everything that can fail here happens before the payment request.
    console.error(`[travel] The payment could not be started. ${describeError(error)}`);
    return actionFail(
      "SERVICE_UNAVAILABLE",
      "Le service est momentanément indisponible. Aucun paiement n'a été effectué. Réessayez plus tard.",
    );
  }
}

/**
 * Checks the customer's latest order for one offer and moves it forward.
 * The browser never chooses the order: it is found with the secret quote
 * cookie. Returns null if there is no order.
 */
export async function getTravelPaymentProgressAction(
  productIndex: number,
): Promise<ActionResult<TravelPaymentProgress | null>> {
  try {
    const quote = await getSavedQuote();
    const offer = quote ? readTravelQuoteOffer(quote, productIndex) : null;
    const orderId = offer ? await findLatestTravelOrderId(offer.quoteCode) : null;
    if (!orderId) return actionOk(null);

    const progress = await advanceTravelOrder(travelOrderDependencies, orderId);
    if (!progress) return actionOk(null);

    // The emails leave after the answer, so the customer does not wait.
    after(() => notifyTravelOrder(travelOrderDependencies, orderId));

    switch (progress.status) {
      case "CONTRACT_ISSUED":
        return actionOk({ orderId, state: "DONE", policyId: progress.externalPolicyId });
      case "PAYMENT_FAILED":
        return actionOk({
          orderId,
          state: "FAILED",
          message: getS3pErrorMessage(progress.errorCode, "Le paiement n'a pas abouti."),
        });
      case "REVIEW":
        return actionOk({ orderId, state: "REVIEW" });
      case "PAYMENT_PENDING":
        return actionOk({
          orderId,
          state: "WAITING_PAYMENT",
          problem:
            progress.errorCode == null
              ? null
              : getS3pErrorMessage(progress.errorCode, "Le paiement n'est pas encore accepté."),
        });
      default:
        return actionOk({ orderId, state: "CREATING_CONTRACT" });
    }
  } catch (error) {
    console.error(`[travel] The payment progress could not be read. ${describeError(error)}`);
    return actionFail("SERVICE_UNAVAILABLE", "Vérification impossible pour le moment.");
  }
}
