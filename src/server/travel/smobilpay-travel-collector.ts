import "server-only";

import axios from "axios";

import { resolveCashoutPayItem } from "@/lib/smobilpay/cashout-pay-item";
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
      return { kind: "NOT_SENT" };
    }
    const quote = await smobilpayService.requestQuote({
      amount: request.amount,
      payItemId: payItem.data.payItemId,
    });
    quoteId = quote.quoteId;
  } catch {
    // Failed before the payment request: nobody can be charged.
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
      return { kind: "UNKNOWN" };
    }
    return {
      kind: "SENT",
      ptn: collection.ptn,
      providerStatus: String(collection.status),
    };
  } catch (error) {
    // Unless it was clearly refused, the request may have reached the
    // customer: it is checked later with our id.
    return (await wasRefused(error, request.reference))
      ? { kind: "NOT_SENT" }
      : { kind: "UNKNOWN" };
  }
}

/**
 * True only if Smobilpay refused the request AND knows no payment with our id
 * (for example: number not accepted, amount too low).
 */
async function wasRefused(error: unknown, reference: string): Promise<boolean> {
  const cause = error instanceof Error ? error.cause : undefined;
  const status = axios.isAxiosError(cause) ? cause.response?.status : undefined;
  if (status == null || status < 400 || status >= 500 || status === 408) {
    return false;
  }
  try {
    const transactions = await smobilpayService.verifyTx({ trid: reference });
    return transactions.length === 0;
  } catch {
    return false;
  }
}
