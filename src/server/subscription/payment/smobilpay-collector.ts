import "server-only";

import { resolveCashoutPayItem } from "@/lib/smobilpay/cashout-pay-item";
import { logCollectError, wasRefused } from "@/lib/smobilpay/collect-error";
import { smobilpayService } from "@/services/smobilpay.service";

import type { CollectRequest, CollectResult } from "./start-payment";

/** "+237690123456" -> "237690123456" (format expected by Smobilpay). */
function toProviderPhone(phone: string): string {
  return phone.replace(/^\+/, "");
}

/**
 * Sends a payment request to Smobilpay (Orange Money / MTN).
 * Reuses the existing Smobilpay service. No personal data is logged.
 */
export async function collectWithSmobilpay(request: CollectRequest): Promise<CollectResult> {
  let quoteId: string;
  try {
    const payItem = await resolveCashoutPayItem(request.channel);
    if (!payItem.ok || !payItem.data) {
      logCollectError("quote", request, payItem.error);
      return { kind: "NOT_SENT" };
    }
    const quote = await smobilpayService.requestQuote({
      amount: request.amount,
      payItemId: payItem.data.payItemId,
    });
    quoteId = quote.quoteId;
  } catch (error) {
    // The quote failed: no request reached the customer's phone.
    logCollectError("quote", request, error);
    return { kind: "NOT_SENT" };
  }

  try {
    const collection = await smobilpayService.collect({
      quoteId,
      customerPhonenumber: toProviderPhone(request.customerPhone),
      customerEmailaddress: request.customerEmail,
      customerName: request.customerName,
      serviceNumber: toProviderPhone(request.paymentPhone),
      trid: request.reference,
    });
    if (!collection.ptn) {
      logCollectError("collect", request, { code: "MISSING_PTN" });
      return { kind: "UNKNOWN" };
    }
    return { kind: "SENT", ptn: collection.ptn, providerStatus: String(collection.status) };
  } catch (error) {
    logCollectError("collect", request, error);
    // Unless it was clearly refused, the request may have reached the
    // customer: it is checked later with our reference.
    return (await wasRefused(error, request.reference))
      ? { kind: "NOT_SENT" }
      : { kind: "UNKNOWN" };
  }
}