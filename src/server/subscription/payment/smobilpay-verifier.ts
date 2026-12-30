import "server-only";

import { smobilpayService } from "@/services/smobilpay.service";

import type { ProviderPayment } from "./check-payment";
import { findPaymentTransaction } from "./payment-lookup";

/**
 * Asks Smobilpay where a payment stands (GET /verifytx).
 * Searches by our reference (trid) first, then with both references.
 * Returns null when there is no clear answer. No personal data is logged.
 */
export async function verifyWithSmobilpay(query: {
  ptn: string | null;
  reference: string;
}): Promise<ProviderPayment | null> {
  const match = await findPaymentTransaction(smobilpayService.verifyTx, query);
  return match
    ? {
        status: match.status,
        amount: match.priceLocalCur,
        reference: match.trid,
        ptn: match.ptn,
        errorCode: match.errorCode,
      }
    : null;
}
