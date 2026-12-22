import {
  classifyProviderStatus,
  PAYMENT_REVIEW_AFTER_MS,
} from "@/server/subscription/payment/payment-rules";

/** The part of a Smobilpay transaction that we read. */
export interface ProviderTransaction {
  ptn?: unknown;
  trid?: unknown;
  status?: unknown;
  timestamp?: unknown;
  priceLocalCur?: unknown;
  errorCode?: unknown;
}

export interface PayableOrder {
  /** Our reference (6 digits, sent as "trid"). */
  id: string;
  /** Smobilpay reference, when Smobilpay gave us one. */
  ptn: string | null;
  amount: number;
  createdAt: Date;
}

export type PaymentCheck =
  | { outcome: "PAID"; ptn: string | null; providerStatus: string }
  | { outcome: "FAILED"; ptn: string | null; providerStatus: string; errorCode: number | null }
  /** The error code, if any, is shown to the customer but decides nothing. */
  | { outcome: "PENDING"; errorCode: number | null }
  | { outcome: "REVIEW"; reason: "AMOUNT_MISMATCH" | "REFERENCE_MISMATCH" | "TOO_LONG" };

/** A transaction this much older than the order belongs to an old payment. */
const OLD_TRANSACTION_MS = 24 * 60 * 60 * 1000;

/**
 * Decides whether an order is paid, from what Smobilpay answered.
 * `transactions` is null when Smobilpay could not be reached.
 */
export function checkTravelPayment(
  order: PayableOrder,
  transactions: readonly ProviderTransaction[] | null,
  now: Date,
): PaymentCheck {
  const matches = (transactions ?? []).filter((item) =>
    order.ptn ? item.ptn === order.ptn : isOurReference(item, order),
  );
  // Our 6-digit number alone does not say which transaction is ours.
  if (matches.length > 1) {
    return { outcome: "REVIEW", reason: "REFERENCE_MISMATCH" };
  }

  const transaction = matches[0];
  const kind = transaction ? readStatus(transaction.status) : "PENDING";

  if (transaction && kind !== "PENDING") {
    const ptn = typeof transaction.ptn === "string" ? transaction.ptn : null;
    const providerStatus = String(transaction.status);
    if (kind === "FAILED") {
      return {
        outcome: "FAILED",
        ptn,
        providerStatus,
        errorCode: readErrorCode(transaction.errorCode),
      };
    }
    // With a ptn, Smobilpay already holds the amount that we asked for.
    // Without it, the amount is the proof that this transaction is ours.
    if (!order.ptn && !(Number(transaction.priceLocalCur) >= order.amount)) {
      return { outcome: "REVIEW", reason: "AMOUNT_MISMATCH" };
    }
    return { outcome: "PAID", ptn, providerStatus };
  }

  const waitedMs = now.getTime() - order.createdAt.getTime();
  return waitedMs >= PAYMENT_REVIEW_AFTER_MS
    ? { outcome: "REVIEW", reason: "TOO_LONG" }
    : { outcome: "PENDING", errorCode: readErrorCode(transaction?.errorCode) };
}

/** Smobilpay sends 0, or nothing, when there is no error. */
function readErrorCode(value: unknown): number | null {
  const code = Number(value);
  return Number.isInteger(code) && code > 0 ? code : null;
}

/** The travel site has always accepted DEBITED as paid, like SUCCESS. */
function readStatus(status: unknown): "SUCCESS" | "FAILED" | "PENDING" {
  return status === "DEBITED" ? "SUCCESS" : classifyProviderStatus(status);
}

function isOurReference(transaction: ProviderTransaction, order: PayableOrder): boolean {
  if (String(transaction.trid) !== order.id) return false;
  const paidAt = Date.parse(String(transaction.timestamp));
  return (
    Number.isNaN(paidAt) || paidAt >= order.createdAt.getTime() - OLD_TRANSACTION_MS
  );
}
