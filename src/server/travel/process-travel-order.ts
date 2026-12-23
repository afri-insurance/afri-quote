import type { ISubscribePolicyRequestBody } from "@/types/travel";

import type { TravelOrderStatus } from "./order-status";
import { checkTravelPayment, type ProviderTransaction } from "./payment-check";

/** Without an answer after this time, the contract request is considered lost. */
export const ISSUING_TIMEOUT_MS = 5 * 60 * 1000;
/** The team is warned when the contract email is still not sent after this time. */
export const EMAIL_ALERT_AFTER_MS = 30 * 60 * 1000;
/** Attempts to save the contract number, the only link between payment and contract. */
const SAVE_CONTRACT_ATTEMPTS = 3;

export interface TravelOrderRecord {
  id: string;
  planName: string;
  destination: string;
  amount: number;
  channel: string;
  paymentPhone: string;
  subscriptionRequest: ISubscribePolicyRequestBody;
  status: TravelOrderStatus;
  ptn: string | null;
  reviewReason: string | null;
  externalPolicyId: string | null;
  emailSentAt: Date | null;
  alertedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TravelOrderChanges {
  ptn?: string;
  providerStatus?: string;
  reviewReason?: string | null;
  externalPolicyId?: string;
  alertedAt?: null;
}

export interface TravelOrderProcessStore {
  findOrder(orderId: string): Promise<TravelOrderRecord | null>;
  /**
   * Moves the order only if it still has the status `from`.
   * Returns false if another request moved it first.
   */
  moveOrder(
    orderId: string,
    from: TravelOrderStatus,
    to: TravelOrderStatus,
    changes?: TravelOrderChanges,
  ): Promise<boolean>;
  markEmailSent(orderId: string): Promise<void>;
  markAlerted(orderId: string): Promise<void>;
}

export type IssueContractResult =
  | { kind: "ISSUED"; policyId: string }
  /** The insurer clearly refused: there is no contract. */
  | { kind: "REFUSED" }
  /** No clear answer: a contract may exist. */
  | { kind: "UNKNOWN" };

export interface ProcessTravelOrderDependencies {
  store: TravelOrderProcessStore;
  /** What Smobilpay knows about this payment. Throws if it cannot answer. */
  findTransactions: (order: {
    id: string;
    ptn: string | null;
  }) => Promise<ProviderTransaction[]>;
  /** Asks the insurer to create the contract. */
  issueContract: (request: ISubscribePolicyRequestBody) => Promise<IssueContractResult>;
  sendContractEmail: (order: TravelOrderRecord) => Promise<void>;
  sendTeamAlert: (order: TravelOrderRecord, reason: string) => Promise<void>;
  now: () => Date;
  /** Technical message for the server logs. Never contains personal data. */
  logError: (message: string) => void;
}

export interface TravelOrderProgress {
  status: TravelOrderStatus;
  externalPolicyId: string | null;
  /** Smobilpay error code of a failed, or not yet accepted, payment. */
  errorCode: number | null;
}

/**
 * Moves an order as far as possible: payment check, then contract request.
 * Safe to call several times, even at the same time: each change is made by
 * only one caller, so the insurer receives only one request per payment.
 */
export async function advanceTravelOrder(
  dependencies: ProcessTravelOrderDependencies,
  orderId: string,
): Promise<TravelOrderProgress | null> {
  const { store } = dependencies;
  const order = await store.findOrder(orderId);
  if (!order) return null;

  let errorCode: number | null = null;
  if (order.status === "PAYMENT_PENDING") {
    errorCode = await checkPayment(dependencies, order);
  } else if (
    order.status === "ISSUING" &&
    dependencies.now().getTime() - order.updatedAt.getTime() >= ISSUING_TIMEOUT_MS
  ) {
    await sendToReview(store, order.id, "ISSUING", "INSURER_NO_ANSWER");
  }

  const current = await store.findOrder(orderId);
  if (current?.status === "PAID") {
    await requestContract(dependencies, current);
  }

  const result = await store.findOrder(orderId);
  return result
    ? { status: result.status, externalPolicyId: result.externalPolicyId, errorCode }
    : null;
}

/**
 * Sends the messages that an order still needs: the contract to the customer,
 * or an alert to the team. A failed message is sent again at the next call.
 */
export async function notifyTravelOrder(
  dependencies: ProcessTravelOrderDependencies,
  orderId: string,
): Promise<void> {
  const { store, logError } = dependencies;
  const order = await store.findOrder(orderId);
  if (!order) return;

  let alertReason: string | null = null;
  if (order.status === "REVIEW") {
    alertReason = order.reviewReason ?? "UNKNOWN";
  }

  if (order.status === "CONTRACT_ISSUED" && !order.emailSentAt) {
    try {
      await dependencies.sendContractEmail(order);
      await store.markEmailSent(order.id);
    } catch {
      logError(`[travel] Order ${order.id}: the contract email was not sent.`);
      const waitedMs = dependencies.now().getTime() - order.updatedAt.getTime();
      if (waitedMs >= EMAIL_ALERT_AFTER_MS) alertReason = "EMAIL_NOT_SENT";
    }
  }

  if (alertReason && !order.alertedAt) {
    try {
      await dependencies.sendTeamAlert(order, alertReason);
      await store.markAlerted(order.id);
    } catch {
      logError(`[travel] Order ${order.id}: the team alert was not sent.`);
    }
  }
}

async function checkPayment(
  { store, findTransactions, now }: ProcessTravelOrderDependencies,
  order: TravelOrderRecord,
): Promise<number | null> {
  let transactions: ProviderTransaction[] | null;
  try {
    transactions = await findTransactions({ id: order.id, ptn: order.ptn });
  } catch {
    transactions = null;
  }

  const check = checkTravelPayment(order, transactions, now());
  if (check.outcome === "REVIEW") {
    await sendToReview(store, order.id, "PAYMENT_PENDING", check.reason);
    return null;
  }
  if (check.outcome === "PENDING") return check.errorCode;

  await store.moveOrder(
    order.id,
    "PAYMENT_PENDING",
    check.outcome === "PAID" ? "PAID" : "PAYMENT_FAILED",
    { providerStatus: check.providerStatus, ...(check.ptn ? { ptn: check.ptn } : {}) },
  );
  return check.outcome === "FAILED" ? check.errorCode : null;
}

async function requestContract(
  dependencies: ProcessTravelOrderDependencies,
  order: TravelOrderRecord,
): Promise<void> {
  const { store, issueContract, logError } = dependencies;
  // Only the caller that makes this change talks to the insurer.
  if (!(await store.moveOrder(order.id, "PAID", "ISSUING"))) return;

  let result: IssueContractResult;
  try {
    result = await issueContract(order.subscriptionRequest);
  } catch {
    result = { kind: "UNKNOWN" };
  }

  if (result.kind !== "ISSUED") {
    await sendToReview(
      store,
      order.id,
      "ISSUING",
      result.kind === "REFUSED" ? "INSURER_REFUSED" : "INSURER_NO_ANSWER",
    );
    return;
  }

  for (let attempt = 1; attempt <= SAVE_CONTRACT_ATTEMPTS; attempt++) {
    try {
      await store.moveOrder(order.id, "ISSUING", "CONTRACT_ISSUED", {
        externalPolicyId: result.policyId,
        reviewReason: null,
        alertedAt: null,
      });
      return;
    } catch {
      // Try again: the contract exists, its number must not be lost.
    }
  }
  logError(
    `[travel] Order ${order.id}: contract ${result.policyId} exists but could not be saved.`,
  );
}

async function sendToReview(
  store: TravelOrderProcessStore,
  orderId: string,
  from: TravelOrderStatus,
  reviewReason: string,
): Promise<void> {
  await store.moveOrder(orderId, from, "REVIEW", { reviewReason, alertedAt: null });
}
