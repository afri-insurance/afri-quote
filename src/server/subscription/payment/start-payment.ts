import { cleanCameroonMobile } from "../persons/field-rules";
import type { SubscriptionStatus } from "../statuses";
import { isPaymentChannel, type PaymentChannel } from "./payment-rules";

/** Longest id accepted (size of the database column). */
const MAX_ID_LENGTH = 191;

/** What the payment needs to know about a subscription. */
export interface PayableSubscription {
  productId: string;
  status: SubscriptionStatus;
  /** Annual premium in FCFA, computed by the server when the subscription was created. */
  premiumAmount: number;
  policyholder: { firstName: string; lastName: string; phone: string } | null;
}

/** A payment ready to be saved. */
export interface NewPayment {
  paymentId: string;
  subscriptionId: string;
  userId: string;
  channel: PaymentChannel;
  amount: number;
  paymentPhone: string;
}

/** What is sent to the payment provider (Smobilpay). */
export interface CollectRequest {
  /** Our reference (sent as "trid"). */
  reference: string;
  channel: PaymentChannel;
  amount: number;
  paymentPhone: string;
  customerPhone: string;
  customerName: string;
  customerEmail: string;
}

export type CollectResult =
  /** The payment request reached the customer's phone. */
  | { kind: "SENT"; ptn: string; providerStatus: string }
  /** Failed before anything was sent: nobody can be charged. */
  | { kind: "NOT_SENT" }
  /** No clear answer: the request may have been sent. Check later with our reference. */
  | { kind: "UNKNOWN" };

/**
 * Where payments are read and saved.
 * The real implementation uses the database (prisma-payment-store.ts).
 */
export interface PaymentStore {
  /** The subscription only if it belongs to this user, otherwise null. */
  findPayableSubscription(
    subscriptionId: string,
    userId: string,
  ): Promise<PayableSubscription | null>;
  /**
   * In one transaction: moves the subscription from SIGNED to
   * PAYMENT_PENDING and saves the payment as PENDING.
   * Returns false (and saves nothing) if something changed in the meantime.
   */
  startPayment(payment: NewPayment): Promise<boolean>;
  /** Saves the provider's reference of a payment request that was sent. */
  saveProviderReference(paymentId: string, ptn: string, providerStatus: string): Promise<void>;
  /**
   * For a request that was never sent: marks the payment FAILED and moves
   * the subscription back to SIGNED, so the customer can try again.
   */
  cancelUnsentPayment(payment: { paymentId: string; subscriptionId: string; userId: string }): Promise<void>;
}

export interface StartPaymentDependencies {
  getSignedInUser: () => Promise<{ id: string; email: string | null } | null>;
  /** The product only if it is open to online subscription. */
  findSubscribableProduct: (productId: string) => unknown;
  store: PaymentStore;
  collect: (request: CollectRequest) => Promise<CollectResult>;
  newPaymentId: () => string;
}

export type StartPaymentResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "NOT_SIGNED_IN"
        | "NOT_FOUND"
        | "INVALID_CHANNEL"
        | "INVALID_PHONE"
        | "NOT_READY"
        | "PAYMENT_IN_PROGRESS"
        | "PRODUCT_UNAVAILABLE"
        | "INVALID_DATA"
        | "CONFLICT"
        | "PROVIDER_UNAVAILABLE";
    };

/**
 * Starts the payment of a signed subscription.
 * The amount always comes from the database, never from the browser.
 * The browser only chooses the channel (Orange / MTN) and the phone that pays.
 */
export async function startPayment(
  dependencies: StartPaymentDependencies,
  input: { subscriptionId: unknown; channel: unknown; paymentPhone: unknown },
): Promise<StartPaymentResult> {
  const user = await dependencies.getSignedInUser();
  if (!user) {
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
  if (!isPaymentChannel(input.channel)) {
    return { ok: false, error: "INVALID_CHANNEL" };
  }
  const paymentPhone = cleanCameroonMobile(input.paymentPhone);
  if (!paymentPhone) {
    return { ok: false, error: "INVALID_PHONE" };
  }

  // Unknown and someone else's subscription get the same answer.
  const subscription = await dependencies.store.findPayableSubscription(
    subscriptionId,
    user.id,
  );
  if (!subscription) {
    return { ok: false, error: "NOT_FOUND" };
  }
  if (subscription.status === "PAYMENT_PENDING") {
    return { ok: false, error: "PAYMENT_IN_PROGRESS" };
  }
  if (subscription.status !== "SIGNED") {
    return { ok: false, error: "NOT_READY" };
  }
  if (!dependencies.findSubscribableProduct(subscription.productId)) {
    return { ok: false, error: "PRODUCT_UNAVAILABLE" };
  }
  const { policyholder } = subscription;
  if (!policyholder || !user.email || !(subscription.premiumAmount > 0)) {
    return { ok: false, error: "INVALID_DATA" };
  }

  const paymentId = dependencies.newPaymentId();
  const started = await dependencies.store.startPayment({
    paymentId,
    subscriptionId,
    userId: user.id,
    channel: input.channel,
    amount: subscription.premiumAmount,
    paymentPhone,
  });
  if (!started) {
    return { ok: false, error: "CONFLICT" };
  }

  const result = await dependencies.collect({
    reference: paymentId,
    channel: input.channel,
    amount: subscription.premiumAmount,
    paymentPhone,
    customerPhone: policyholder.phone,
    customerName: `${policyholder.firstName} ${policyholder.lastName}`,
    customerEmail: user.email,
  });

  if (result.kind === "NOT_SENT") {
    await dependencies.store.cancelUnsentPayment({
      paymentId,
      subscriptionId,
      userId: user.id,
    });
    return { ok: false, error: "PROVIDER_UNAVAILABLE" };
  }
  if (result.kind === "SENT") {
    await dependencies.store.saveProviderReference(
      paymentId,
      result.ptn,
      result.providerStatus,
    );
  }
  // SENT or UNKNOWN: the payment stays PENDING and is checked with our reference.
  return { ok: true };
}