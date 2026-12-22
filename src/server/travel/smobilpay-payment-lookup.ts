import type { ProviderTransaction } from "./payment-check";

export interface PaymentLookupDependencies {
  /** Existing Smobilpay call (GET /verifytx). It only reads. */
  verifyTx: (params: { ptn?: string; trid?: string }) => Promise<ProviderTransaction[]>;
  /** Technical message for the server logs. Never contains personal data. */
  log: (message: string) => void;
}

/**
 * Asks Smobilpay what it knows about the payment of an order.
 * Our number alone comes first: it is what the old "check my payment" button
 * sent. Both numbers together are tried only if our payment is not found.
 * Throws if Smobilpay answered neither question.
 */
export async function findTravelTransactions(
  { verifyTx, log }: PaymentLookupDependencies,
  order: { id: string; ptn: string | null },
): Promise<ProviderTransaction[]> {
  const questions = order.ptn
    ? [{ trid: order.id }, { ptn: order.ptn, trid: order.id }]
    : [{ trid: order.id }];

  let answered = false;
  let lastError: unknown;
  for (const question of questions) {
    const asked = Object.keys(question).join("+");
    try {
      const transactions = await verifyTx(question);
      answered = true;
      const ours = transactions.filter((item) =>
        order.ptn ? item.ptn === order.ptn : String(item.trid) === order.id,
      );
      if (ours.length > 0) {
        const { status, errorCode } = ours[0];
        if (Number(errorCode) > 0) {
          log(
            `[travel] Order ${order.id}: Smobilpay (${asked}) status ${String(status)}, code ${String(errorCode)}.`,
          );
        }
        return ours;
      }
      log(
        `[travel] Order ${order.id}: payment not found by Smobilpay (${asked}), ${transactions.length} other(s).`,
      );
    } catch (error) {
      lastError = error;
      log(`[travel] Order ${order.id}: Smobilpay did not answer (${asked}).`);
    }
  }

  if (!answered) throw lastError;
  return [];
}
