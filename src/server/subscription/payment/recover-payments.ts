/** Payments handled at the same time. */
const BATCH_SIZE = 5;

export interface RecoverSubscriptionPaymentsDependencies {
  /** Payments that still need a check or a team alert. */
  findOpenPaymentIds: () => Promise<string[]>;
  advance: (paymentId: string) => Promise<unknown>;
  notify: (paymentId: string) => Promise<void>;
  /** False when there is no time left to start new payments. */
  hasTimeLeft: () => boolean;
  logError: (message: string) => void;
}

/**
 * Finishes the payments that the customer's page did not finish.
 * One payment that fails never stops the others.
 */
export async function recoverSubscriptionPayments({
  findOpenPaymentIds,
  advance,
  notify,
  hasTimeLeft,
  logError,
}: RecoverSubscriptionPaymentsDependencies): Promise<{ found: number; handled: number }> {
  const paymentIds = await findOpenPaymentIds();
  let handled = 0;

  for (let start = 0; start < paymentIds.length && hasTimeLeft(); start += BATCH_SIZE) {
    const batch = paymentIds.slice(start, start + BATCH_SIZE);
    await Promise.all(
      batch.map(async (paymentId) => {
        try {
          await advance(paymentId);
          await notify(paymentId);
          handled += 1;
        } catch {
          logError(`[subscription] Payment ${paymentId}: the recovery failed.`);
        }
      }),
    );
  }
  return { found: paymentIds.length, handled };
}
