import type { SubscriptionStatus } from "../statuses";
import { decidePaymentOutcome, readProviderErrorCode } from "./payment-rules";

/** Longest id accepted (size of the database column). */
const MAX_ID_LENGTH = 191;

/** Longest provider status saved (size of the database column). */
const MAX_PROVIDER_STATUS_LENGTH = 30;

/** The payment that is still open (waiting for an answer or for a person). */
export interface OpenPayment {
  paymentId: string;
  status: "PENDING" | "REVIEW";
  /** Amount asked, in FCFA. */
  amount: number;
  /** Smobilpay reference, unknown if the request got no clear answer. */
  ptn: string | null;
  createdAt: Date;
}

export interface PaymentCheckState {
  subscriptionStatus: SubscriptionStatus;
  openPayment: OpenPayment | null;
}

/** What Smobilpay says about a payment. Values are unchecked. */
export interface ProviderPayment {
  status: unknown;
  amount: unknown;
  /** Our reference ("trid") as returned by Smobilpay. */
  reference: unknown;
  ptn: unknown;
  /** Why the payment failed, when Smobilpay says it. */
  errorCode?: unknown;
}

/**
 * Where payments are read and updated.
 * The real implementation uses the database (prisma-payment-store.ts).
 * Each "mark" method returns false (and changes nothing) if the payment or
 * the subscription changed in the meantime.
 */
export interface PaymentCheckStore {
  /** The state only if the subscription belongs to this user, otherwise null. */
  findPaymentCheckState(subscriptionId: string, userId: string): Promise<PaymentCheckState | null>;
  /** Payment SUCCESS and subscription PAID, in one transaction. */
  markPaid(payment: {
    paymentId: string;
    subscriptionId: string;
    ptn: string | null;
    providerStatus: string | null;
  }): Promise<boolean>;
  /** Payment FAILED and subscription back to SIGNED, in one transaction. */
  markFailed(payment: {
    paymentId: string;
    subscriptionId: string;
    providerStatus: string | null;
  }): Promise<boolean>;
  /** Payment REVIEW: a person must check it. The subscription stays PAYMENT_PENDING. */
  markForReview(payment: {
    paymentId: string;
    reason: string;
    providerStatus: string | null;
  }): Promise<void>;
}

/** What is needed to decide a payment, with or without a signed-in customer. */
export interface SettlePaymentDependencies {
  store: Pick<PaymentCheckStore, "markPaid" | "markFailed" | "markForReview">;
  /** Asks Smobilpay. Returns null when there is no clear answer. */
  verify: (query: { ptn: string | null; reference: string }) => Promise<ProviderPayment | null>;
  now: () => Date;
}

export interface CheckPaymentDependencies extends SettlePaymentDependencies {
  getSignedInUserId: () => Promise<string | null>;
  store: PaymentCheckStore;
}

export type PaymentState = "NOT_STARTED" | "PENDING" | "PAID" | "FAILED" | "REVIEW";

/** The error code tells the customer why the payment failed. It decides nothing and is not saved. */
export type SettledPayment =
  | { state: Exclude<PaymentState, "FAILED"> }
  | { state: "FAILED"; errorCode: number | null };

export type CheckPaymentResult =
  | ({ ok: true } & SettledPayment)
  | { ok: false; error: "NOT_SIGNED_IN" | "NOT_FOUND" };

function toProviderStatus(status: unknown): string | null {
  return typeof status === "string" ? status.slice(0, MAX_PROVIDER_STATUS_LENGTH) : null;
}

/**
 * Tells the customer where their payment stands.
 * The answer always comes from Smobilpay, asked by the server:
 * the browser never decides that a payment succeeded.
 */
export async function checkPayment(
  dependencies: CheckPaymentDependencies,
  input: { subscriptionId: unknown },
): Promise<CheckPaymentResult> {
  const userId = await dependencies.getSignedInUserId();
  if (!userId) {
    return { ok: false, error: "NOT_SIGNED_IN" };
  }

  const { subscriptionId } = input;
  if (
    typeof subscriptionId !== "string" ||
    subscriptionId.length === 0 ||
    subscriptionId.length > MAX_ID_LENGTH
  ) {
    return { ok: false, error: "NOT_FOUND" };
  }

  // Unknown and someone else's subscription get the same answer.
  const state = await dependencies.store.findPaymentCheckState(subscriptionId, userId);
  if (!state) {
    return { ok: false, error: "NOT_FOUND" };
  }
  if (state.subscriptionStatus === "PAID" || state.subscriptionStatus === "CONTRACT_ISSUED") {
    return { ok: true, state: "PAID" };
  }
  const payment = state.openPayment;
  if (!payment) {
    return { ok: true, state: "NOT_STARTED" };
  }
  if (payment.status === "REVIEW") {
    // A person checks it: no automatic decision anymore.
    return { ok: true, state: "REVIEW" };
  }
  return {
    ok: true,
    ...(await settlePendingPayment(dependencies, { ...payment, subscriptionId })),
  };
}

/**
 * Asks Smobilpay about a PENDING payment, then saves the decision.
 * Shared by the payment page and the recovery job: the only place where a
 * payment becomes paid. The caller has already checked who may ask.
 */
export async function settlePendingPayment(
  dependencies: SettlePaymentDependencies,
  payment: Pick<OpenPayment, "paymentId" | "amount" | "ptn" | "createdAt"> & {
    subscriptionId: string;
  },
): Promise<SettledPayment> {
  const { subscriptionId } = payment;
  const provider = await dependencies.verify({
    ptn: payment.ptn,
    reference: payment.paymentId,
  });
  const decision = decidePaymentOutcome({
    providerStatus: provider?.status,
    providerAmount: provider?.amount,
    providerReference: provider?.reference,
    paymentId: payment.paymentId,
    expectedAmount: payment.amount,
    createdAt: payment.createdAt,
    now: dependencies.now(),
  });
  const providerStatus = toProviderStatus(provider?.status);

  switch (decision.outcome) {
    case "PAID": {
      const ptn =
        payment.ptn ?? (typeof provider?.ptn === "string" && provider.ptn ? provider.ptn : null);
      const saved = await dependencies.store.markPaid({
        paymentId: payment.paymentId,
        subscriptionId,
        ptn,
        providerStatus,
      });
      // Not saved: something changed meanwhile; the next check reads the new state.
      return { state: saved ? "PAID" : "PENDING" };
    }
    case "FAILED": {
      const saved = await dependencies.store.markFailed({
        paymentId: payment.paymentId,
        subscriptionId,
        providerStatus,
      });
      return saved
        ? { state: "FAILED", errorCode: readProviderErrorCode(provider?.errorCode) }
        : { state: "PENDING" };
    }
    case "REVIEW":
      await dependencies.store.markForReview({
        paymentId: payment.paymentId,
        reason: decision.reason,
        providerStatus,
      });
      return { state: "REVIEW" };
    case "PENDING":
      return { state: "PENDING" };
  }
}
