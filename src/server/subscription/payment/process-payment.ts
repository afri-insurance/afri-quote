import type { SubscriptionStatus } from "../statuses";
import {
  settlePendingPayment,
  type PaymentState,
  type SettlePaymentDependencies,
} from "./check-payment";
import type { PaymentStatus } from "./payment-rules";

/** A payment read by the server itself, without a signed-in customer. */
export interface PaymentRecord {
  paymentId: string;
  subscriptionId: string;
  subscriptionStatus: SubscriptionStatus;
  status: PaymentStatus;
  /** Amount asked, in FCFA. */
  amount: number;
  channel: string;
  paymentPhone: string;
  ptn: string | null;
  reviewReason: string | null;
  alertedAt: Date | null;
  createdAt: Date;
}

export interface PaymentRecoveryStore {
  /** No ownership check: never call it with an id sent by a browser. */
  findPaymentById(paymentId: string): Promise<PaymentRecord | null>;
  markAlerted(paymentId: string): Promise<void>;
}

export interface AdvancePaymentDependencies extends SettlePaymentDependencies {
  recoveryStore: Pick<PaymentRecoveryStore, "findPaymentById">;
}

/**
 * Checks a payment when the customer is gone. Same decision as the payment
 * page. Safe to call at the same time as the page: only one of them can move
 * the payment. Returns null when there is nothing to check.
 */
export async function advanceSubscriptionPayment(
  dependencies: AdvancePaymentDependencies,
  paymentId: string,
): Promise<PaymentState | null> {
  const payment = await dependencies.recoveryStore.findPaymentById(paymentId);
  if (
    !payment ||
    payment.status !== "PENDING" ||
    payment.subscriptionStatus !== "PAYMENT_PENDING"
  ) {
    return null;
  }
  return settlePendingPayment(dependencies, payment);
}

export interface NotifyPaymentDependencies {
  recoveryStore: PaymentRecoveryStore;
  /** Returns false if the alerts are turned off. Throws if the email failed. */
  sendTeamAlert: (payment: PaymentRecord) => Promise<boolean>;
  /** Technical message for the server logs. Never contains personal data. */
  logError: (message: string) => void;
}

/**
 * Warns the team once about a payment that a person must check.
 * An alert that was not sent is tried again at the next call.
 */
export async function notifySubscriptionPayment(
  { recoveryStore, sendTeamAlert, logError }: NotifyPaymentDependencies,
  paymentId: string,
): Promise<void> {
  const payment = await recoveryStore.findPaymentById(paymentId);
  if (!payment || payment.status !== "REVIEW" || payment.alertedAt) {
    return;
  }
  try {
    if (await sendTeamAlert(payment)) {
      await recoveryStore.markAlerted(payment.paymentId);
    }
  } catch {
    logError(`[subscription] Payment ${payment.paymentId}: the team alert was not sent.`);
  }
}
