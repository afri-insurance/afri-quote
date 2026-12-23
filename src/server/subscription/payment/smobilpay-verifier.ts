import "server-only";

import { smobilpayService } from "@/services/smobilpay.service";

import type { ProviderPayment } from "./check-payment";

/**
 * Asks Smobilpay where a payment stands (GET /verifytx).
 * Searches by Smobilpay's reference (ptn) when we have it, otherwise by ours (trid).
 * Returns null when there is no clear answer. No personal data is logged.
 */
export async function verifyWithSmobilpay(query: {
  ptn: string | null;
  reference: string;
}): Promise<ProviderPayment | null> {
  try {
    const results = await smobilpayService.verifyTx(
      query.ptn ? { ptn: query.ptn } : { trid: query.reference },
    );
    const match = results.find((result) =>
      query.ptn ? result.ptn === query.ptn : result.trid === query.reference,
    );
    if (!match) {
      return null;
    }
    return {
      status: match.status,
      amount: match.priceLocalCur,
      reference: match.trid,
      ptn: match.ptn,
    };
  } catch {
    return null;
  }
}
