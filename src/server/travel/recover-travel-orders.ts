/** Orders handled at the same time. */
const BATCH_SIZE = 5;

export interface RecoverTravelOrdersDependencies {
  findUnfinishedOrderIds: () => Promise<string[]>;
  advance: (orderId: string) => Promise<unknown>;
  notify: (orderId: string) => Promise<void>;
  /** False when there is no time left to start new orders. */
  hasTimeLeft: () => boolean;
  logError: (message: string) => void;
}

/**
 * Finishes the orders that the customer's page did not finish.
 * One order that fails never stops the others.
 */
export async function recoverTravelOrders({
  findUnfinishedOrderIds,
  advance,
  notify,
  hasTimeLeft,
  logError,
}: RecoverTravelOrdersDependencies): Promise<{ found: number; handled: number }> {
  const orderIds = await findUnfinishedOrderIds();
  let handled = 0;

  for (let start = 0; start < orderIds.length && hasTimeLeft(); start += BATCH_SIZE) {
    const batch = orderIds.slice(start, start + BATCH_SIZE);
    await Promise.all(
      batch.map(async (orderId) => {
        try {
          await advance(orderId);
          await notify(orderId);
          handled += 1;
        } catch {
          logError(`[travel] Order ${orderId}: the recovery failed.`);
        }
      }),
    );
  }
  return { found: orderIds.length, handled };
}
