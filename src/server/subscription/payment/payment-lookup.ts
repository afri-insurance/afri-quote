/** The part of a Smobilpay transaction needed to find our payment. */
interface TransactionReferences {
  ptn: string;
  trid: string;
}

/**
 * Finds our payment at Smobilpay (same order of questions as the travel site).
 * Our reference ("trid") alone comes first. Both references together are tried
 * only if the payment is not found. Returns null when there is no clear answer:
 * the payment then stays pending, it is never taken for a failure.
 */
export async function findPaymentTransaction<T extends TransactionReferences>(
  /** Existing Smobilpay call (GET /verifytx). It only reads. */
  verifyTx: (params: { ptn?: string; trid?: string }) => Promise<T[]>,
  query: { ptn: string | null; reference: string },
): Promise<T | null> {
  const { ptn, reference } = query;
  const questions = ptn
    ? [{ trid: reference }, { ptn, trid: reference }]
    : [{ trid: reference }];

  for (const question of questions) {
    try {
      const transactions = await verifyTx(question);
      const ours = transactions.find((item) =>
        ptn ? item.ptn === ptn : item.trid === reference,
      );
      if (ours) {
        return ours;
      }
    } catch {
      // No answer to this question: try the next one, if any.
    }
  }
  return null;
}
