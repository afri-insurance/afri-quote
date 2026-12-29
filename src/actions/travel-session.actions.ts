"use server";

import axios from "axios";
import { cookies } from "next/headers";

import {
  EVO_POLICY_ID_COOKIE,
  EVO_QUOTE_CODE_COOKIE,
  EVO_QUOTE_SESSION_COOKIE,
} from "@/lib/constants/cookies";
import {
  EVO_PRODUCT_NOT_FOUND_CODE,
  EVO_QUOTE_NOT_FOUND_CODE,
} from "@/lib/constants/evo-api";
import { formatQuoteErrorDisplay } from "@/lib/travel/format-quote-error";
import { actionFail, actionOk } from "@/lib/http/action-result";
import { readAxiosErrorMessage, readAxiosFeCode } from "@/lib/http/axios-error-body";
import {
  createQuoteSessionId,
  peekTravelQuoteSession,
} from "@/lib/server/travel-quote-cache";
import { getTravelSessionCookieBase } from "@/lib/server/travel-session-cookie-base";
import {
  cancelPolicyInputSchema,
  updatePolicyInputSchema,
} from "@/schemas/travel";
import { travelService } from "@/services/travel.service";
import {
  extractSelectedTravelQuoteProduct,
  extractTravelQuoteContext,
  extractTravelQuoteProductSummaries,
} from "@/lib/travel/evo-quote-response";
import { describeError } from "@/server/travel/describe-error";
import { justBoughtTravelPolicy, ownsTravelPolicy } from "@/server/travel/policy-access";
import { POLICY_SELF_SERVICE_ENABLED } from "@/server/travel/policy-self-service";
import type { ActionResult } from "@/types/action-result";
import type {
  IGetQuotePayload,
  IGetQuoteResponseDto,
  IPolicyData,
  SelectTravelQuoteProductActionData,
  TravelQuoteActionData,
} from "@/types/travel";

const cookieBase = getTravelSessionCookieBase();

/** Same answer for an unknown contract and for someone else's contract. */
function policyNotFound<T>(): ActionResult<T> {
  return actionFail(
    "POLICY_NOT_FOUND",
    "Police introuvable. Connectez-vous à votre espace client.",
  );
}

function policySelfServiceClosed<T>(): ActionResult<T> {
  return actionFail(
    "POLICY_SELF_SERVICE_CLOSED",
    "La modification et l'annulation en ligne ne sont pas disponibles. Contactez Afri Insurance.",
  );
}

export async function requestTravelQuoteAction(
  payload: IGetQuotePayload,
): Promise<ActionResult<TravelQuoteActionData>> {
  try {
    const result: IGetQuoteResponseDto = await travelService.getQuote(payload);

    let sessionId: string;
    try {
      sessionId = await createQuoteSessionId(result);
    } catch (error) {
      console.error(
        `[travel] The quote could not be saved in the database. ${describeError(error)}`,
      );
      return actionFail(
        "SERVICE_UNAVAILABLE",
        "Le service est momentanément indisponible. Aucun paiement n'a été effectué. Réessayez plus tard.",
      );
    }
    const cookieStore = await cookies();
    cookieStore.set(EVO_QUOTE_SESSION_COOKIE, sessionId, cookieBase);
    cookieStore.delete(EVO_QUOTE_CODE_COOKIE);
    cookieStore.delete(EVO_POLICY_ID_COOKIE);

    return actionOk({
      products: extractTravelQuoteProductSummaries(result),
      quoteContext: extractTravelQuoteContext(result),
    });
  } catch (e) {
    const feCode = readAxiosFeCode(e);
    const rawMessage = readAxiosErrorMessage(e);
    const formatted = formatQuoteErrorDisplay(rawMessage, feCode);

    if (
      axios.isAxiosError(e) &&
      e.response?.status === 422 &&
      (feCode === EVO_QUOTE_NOT_FOUND_CODE ||
        feCode === EVO_PRODUCT_NOT_FOUND_CODE)
    ) {
      return actionFail<TravelQuoteActionData>(
        feCode,
        formatted.message,
      );
    }

    return actionFail<TravelQuoteActionData>(
      formatted.code,
      formatted.message,
    );
  }
}

export async function selectTravelQuoteProductAction(
  productIndex: number,
): Promise<ActionResult<SelectTravelQuoteProductActionData>> {
  if (!Number.isInteger(productIndex) || productIndex < 0) {
    return actionFail("INVALID_PRODUCT_INDEX", "Index de produit invalide.");
  }

  const cookieStore = await cookies();
  const sessionId = cookieStore.get(EVO_QUOTE_SESSION_COOKIE)?.value;
  if (!sessionId) {
    return actionFail(
      "SESSION_MISSING",
      "Session expirée ou absente. Relancez une cotation.",
    );
  }

  let raw: IGetQuoteResponseDto | null;
  try {
    raw = await peekTravelQuoteSession(sessionId);
  } catch (error) {
    console.error(
      `[travel] The quote could not be read from the database. ${describeError(error)}`,
    );
    return actionFail(
      "SERVICE_UNAVAILABLE",
      "Le service est momentanément indisponible. Aucun paiement n'a été effectué. Réessayez plus tard.",
    );
  }
  if (raw == null) {
    return actionFail(
      "SESSION_EXPIRED",
      "Session de devis expirée. Relancez une cotation.",
    );
  }

  const selected = extractSelectedTravelQuoteProduct(raw, productIndex);
  if (!selected) {
    return actionFail(
      "QUOTE_CODE_NOT_FOUND",
      "Produit de devis introuvable pour cet index.",
    );
  }

  const quoteCode = selected.products[0]?.quote_code;
  if (!quoteCode) {
    return actionFail(
      "QUOTE_CODE_NOT_FOUND",
      "Code de devis manquant pour ce produit.",
    );
  }

  cookieStore.set(EVO_QUOTE_CODE_COOKIE, quoteCode, cookieBase);
  return actionOk(selected);
}

export async function getTravelPolicyAction(
  policyId: string,
): Promise<ActionResult<IPolicyData>> {
  if (!policyId) {
    return actionFail("INVALID_POLICY_ID", "Identifiant de police invalide.");
  }
  try {
    const allowed =
      (await ownsTravelPolicy(policyId)) || (await justBoughtTravelPolicy(policyId));
    if (!allowed) return policyNotFound();
    const data = await travelService.getPolicy(policyId);
    return actionOk(data as IPolicyData);
  } catch (e) {
    return actionFail(readAxiosFeCode(e), readAxiosErrorMessage(e));
  }
}

export async function cancelTravelPolicyAction(input: {
  policyId: string;
  cancellation_reason: string;
}): Promise<ActionResult<Record<string, never>>> {
  if (!POLICY_SELF_SERVICE_ENABLED) return policySelfServiceClosed();
  if (!input.policyId) {
    return actionFail("INVALID_POLICY_ID", "Identifiant de police invalide.");
  }

  const parsed = cancelPolicyInputSchema.safeParse({
    cancellation_reason: input.cancellation_reason,
  });
  if (!parsed.success) {
    return actionFail(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Données d'annulation invalides.",
    );
  }

  try {
    if (!(await ownsTravelPolicy(input.policyId))) return policyNotFound();
    await travelService.cancelPolicy(input.policyId, parsed.data);
    return actionOk({});
  } catch (e) {
    return actionFail(readAxiosFeCode(e), readAxiosErrorMessage(e));
  }
}

export async function updateTravelPolicyAction(input: {
  policyId: string;
  payload: Record<string, unknown>;
}): Promise<ActionResult<Record<string, never>>> {
  if (!POLICY_SELF_SERVICE_ENABLED) return policySelfServiceClosed();
  if (!input.policyId) {
    return actionFail("INVALID_POLICY_ID", "Identifiant de police invalide.");
  }
  const parsed = updatePolicyInputSchema.safeParse(input.payload);
  if (!parsed.success) {
    return actionFail(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ??
        "Le payload de mise à jour est invalide.",
    );
  }

  try {
    if (!(await ownsTravelPolicy(input.policyId))) return policyNotFound();
    await travelService.updatePolicy(input.policyId, parsed.data);
    return actionOk({});
  } catch (e) {
    return actionFail(readAxiosFeCode(e), readAxiosErrorMessage(e));
  }
}

export async function getTravelPlansAction(): Promise<unknown> {
  return travelService.getPlans();
}
