import "server-only";

import { resolveCashoutPayItem } from "@/lib/smobilpay/cashout-pay-item";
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
  const resolved = await resolveCashoutPayItem(request.channel);
  if (!resolved.ok || !resolved.data) {
    return { kind: "NOT_SENT" };
  }

  let quoteId: string;
  try {
    const quote = await smobilpayService.requestQuote({
      amount: request.amount,
      payItemId: resolved.data.payItemId,
    });
    quoteId = quote.quoteId;
  } catch {
    // The quote failed: no request reached the customer's phone.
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
    return { kind: "SENT", ptn: collection.ptn, providerStatus: String(collection.status) };
  } catch {
    // The request may have reached Smobilpay: it is checked later with our reference.
    return { kind: "UNKNOWN" };
  }
}