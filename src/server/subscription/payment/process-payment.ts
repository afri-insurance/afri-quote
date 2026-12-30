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
  customerNotifiedAt: Date | null;
  staffNotifiedAt: Date | null;
  createdAt: Date;
}

/** The date that remembers each email of a payment. */
export type PaymentEmailField = "alertedAt" | "customerNotifiedAt" | "staffNotifiedAt";

export interface PaymentRecoveryStore {
  /** No ownership check: never call it with an id sent by a browser. */
  findPaymentById(paymentId: string): Promise<PaymentRecord | null>;
  /**
   * Runs `send` only if this email was not sent yet and nobody else is sending
   * it now. Writes the date if `send` returns true. If it returns false or
   * throws, the email can be sent again later.
   */
  sendOnce(
    paymentId: string,
    field: PaymentEmailField,
    send: () => Promise<boolean>,
  ): Promise<void>;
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
  return (await settlePendingPayment(dependencies, payment)).state;
}

export interface NotifyPaymentDependencies {
  recoveryStore: PaymentRecoveryStore;
  /** Each sender returns false if it could not send yet, and throws if the email failed. */
  sendTeamAlert: (payment: PaymentRecord) => Promise<boolean>;
  sendCustomerConfirmation: (payment: PaymentRecord) => Promise<boolean>;
  sendStaffNotification: (payment: PaymentRecord) => Promise<boolean>;
  /** Name of an error for the logs, without personal data. */
  describeError: (error: unknown) => string;
  /** Technical message for the server logs. Never contains personal data. */
  logError: (message: string) => void;
}

/**
 * Sends the emails that a payment still needs, each one once: the confirmation
 * to the customer and the details to the staff when the subscription is paid,
 * or an alert when a person must check the payment. One email that fails never
 * stops the other, and is tried again at the next call.
 */
export async function notifySubscriptionPayment(
  dependencies: NotifyPaymentDependencies,
  paymentId: string,
): Promise<void> {
  const { recoveryStore, describeError, logError } = dependencies;
  const payment = await recoveryStore.findPaymentById(paymentId);
  if (!payment) {
    return;
  }

  const sendOnce = async (
    field: PaymentEmailField,
    label: string,
    send: (payment: PaymentRecord) => Promise<boolean>,
  ) => {
    if (payment[field]) {
      return;
    }
    try {
      await recoveryStore.sendOnce(payment.paymentId, field, () => send(payment));
    } catch (error) {
      logError(
        `[subscription] Payment ${payment.paymentId}: the ${label} was not sent. ${describeError(error)}`,
      );
    }
  };

  if (payment.status === "REVIEW") {
    await sendOnce("alertedAt", "team alert", dependencies.sendTeamAlert);
  }
  // Once the contract is issued, announcing it "within 48 hours" makes no sense.
  if (payment.status === "SUCCESS" && payment.subscriptionStatus === "PAID") {
    await sendOnce(
      "customerNotifiedAt",
      "customer email",
      dependencies.sendCustomerConfirmation,
    );
    await sendOnce("staffNotifiedAt", "staff email", dependencies.sendStaffNotification);
  }
}
