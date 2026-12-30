import "server-only";

import { resolveCashoutPayItem } from "@/lib/smobilpay/cashout-pay-item";
import { logCollectError, wasRefused } from "@/lib/smobilpay/collect-error";
import { smobilpayService } from "@/services/smobilpay.service";

import type { TravelCollectRequest, TravelCollectResult } from "./start-travel-payment";

/**
 * Sends a payment request to Smobilpay (Orange Money / MTN).
 * Reuses the existing Smobilpay service. No personal data is logged.
 */
export async function collectTravelPayment(
  request: TravelCollectRequest,
): Promise<TravelCollectResult> {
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
    // Failed before the payment request: nobody can be charged.
    logCollectError("quote", request, error);
    return { kind: "NOT_SENT" };
  }

  try {
    const collection = await smobilpayService.collect({
      quoteId,
      customerPhonenumber: request.customerPhone,
      customerEmailaddress: request.customerEmail,
      customerName: request.customerName,
      customerAddress: request.customerAddress,
      serviceNumber: request.paymentPhone,
      trid: request.reference,
    });
    if (!collection.ptn) {
      logCollectError("collect", request, { code: "MISSING_PTN" });
      return { kind: "UNKNOWN" };
    }
    return {
      kind: "SENT",
      ptn: collection.ptn,
      providerStatus: String(collection.status),
    };
  } catch (error) {
    logCollectError("collect", request, error);
    // Unless it was clearly refused, the request may have reached the
    // customer: it is checked later with our id.
    return (await wasRefused(error, request.reference))
      ? { kind: "NOT_SENT" }
      : { kind: "UNKNOWN" };
  }
}
