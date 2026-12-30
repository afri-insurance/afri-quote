/**
 * Payment rules (Orange Money / MTN through Smobilpay).
 * Pure functions: no database, no network call.
 */

export const PAYMENT_CHANNELS = ["om", "momo"] as const;
export type PaymentChannel = (typeof PAYMENT_CHANNELS)[number];

/** Status of a payment attempt, as saved in our database. */
export const PAYMENT_STATUSES = ["PENDING", "SUCCESS", "FAILED", "REVIEW"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Without a final answer after 30 minutes, a person must check the payment. */
export const PAYMENT_REVIEW_AFTER_MS = 30 * 60 * 1000;

/** Smobilpay statuses that mean the customer paid (DEBITED: same rule as the travel site). */
const PROVIDER_SUCCESS = new Set(["SUCCESS", "DEBITED"]);
/** Smobilpay statuses that mean the payment did not happen (or was refunded). */
const PROVIDER_FAILED = new Set(["ERRORED", "REVERSED", "ERROREDREFUNDED"]);

export function isPaymentChannel(value: unknown): value is PaymentChannel {
  return (
    typeof value === "string" &&
    (PAYMENT_CHANNELS as readonly string[]).includes(value)
  );
}

/**
 * Reads a Smobilpay status. Anything unknown is treated as "still pending":
 * an unexpected answer must never be taken for a successful payment.
 */
export function classifyProviderStatus(
  status: unknown,
): "SUCCESS" | "FAILED" | "PENDING" {
  if (typeof status === "string" && PROVIDER_SUCCESS.has(status)) {
    return "SUCCESS";
  }
  if (typeof status === "string" && PROVIDER_FAILED.has(status)) {
    return "FAILED";
  }
  return "PENDING";
}

/** Error code of a Smobilpay transaction. Smobilpay sends 0, or nothing, when there is no error. */
export function readProviderErrorCode(value: unknown): number | null {
  const code = Number(value);
  return Number.isInteger(code) && code > 0 ? code : null;
}

export type PaymentOutcome =
  | { outcome: "PAID" }
  | { outcome: "FAILED" }
  | { outcome: "PENDING" }
  | {
      outcome: "REVIEW";
      reason: "AMOUNT_MISMATCH" | "REFERENCE_MISMATCH" | "TOO_LONG";
    };

/**
 * Decides what to do with a payment from Smobilpay's answer.
 * A payment counts as paid only if Smobilpay says so (see PROVIDER_SUCCESS), for our own
 * reference and for at least the expected amount. Doubtful cases go to a
 * person (REVIEW) instead of being accepted or refused automatically.
 */
export function decidePaymentOutcome(input: {
  providerStatus: unknown;
  /** Amount Smobilpay says was paid. */
  providerAmount: unknown;
  /** Our reference, as returned by Smobilpay. */
  providerReference: unknown;
  /** Our reference for this payment. */
  paymentId: string;
  /** Amount we asked for, in FCFA. */
  expectedAmount: number;
  createdAt: Date;
  now: Date;
}): PaymentOutcome {
  const kind = classifyProviderStatus(input.providerStatus);

  if (kind === "SUCCESS") {
    if (input.providerReference !== input.paymentId) {
      return { outcome: "REVIEW", reason: "REFERENCE_MISMATCH" };
    }
    const paid = Number(input.providerAmount);
    if (!Number.isFinite(paid) || paid < input.expectedAmount) {
      return { outcome: "REVIEW", reason: "AMOUNT_MISMATCH" };
    }
    return { outcome: "PAID" };
  }

  if (kind === "FAILED") {
    return { outcome: "FAILED" };
  }

  const waitedMs = input.now.getTime() - input.createdAt.getTime();
  return waitedMs >= PAYMENT_REVIEW_AFTER_MS
    ? { outcome: "REVIEW", reason: "TOO_LONG" }
    : { outcome: "PENDING" };
}