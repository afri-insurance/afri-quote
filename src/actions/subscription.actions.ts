"use server";

import { randomUUID } from "node:crypto";

import { getServerSession } from "next-auth";
import { headers } from "next/headers";
import { after } from "next/server";

import { authOptions } from "@/auth";
import { getSignatureCodeSecret } from "@/lib/env/server";
import { readClientIp } from "@/lib/http/client-ip";
import { sendSms } from "@/server/sms/send-sms";
import {
  changeSubscriptionChoice,
  type ChangeChoiceResult,
} from "@/server/subscription/change-choice";
import { loadOwnedSubscription } from "@/server/subscription/load-subscription-page";
import { getSubscribableProduct } from "@/server/subscription/products";
import { prismaPersonsStore } from "@/server/subscription/prisma-persons-store";
import { runSubscriptionCreation } from "@/server/subscription/prisma-subscription-store";
import { buildSubscriptionReview } from "@/server/subscription/review/build-review";
import {
  saveSubscriptionPersons,
  type SavePersonsResult,
} from "@/server/subscription/save-persons";
import { prismaChallengeStore } from "@/server/subscription/signature/prisma-challenge-store";
import { prismaSignatureStore } from "@/server/subscription/signature/prisma-signature-store";
import {
  signSubscription,
  type SignSubscriptionResult,
} from "@/server/subscription/signature/sign-subscription";
import {
  requestSignatureCode,
  type RequestSignatureCodeResult,
} from "@/server/subscription/signature/request-signature-code";
import { generateSignatureCode } from "@/server/subscription/signature/signature-code";
import { SMS_SIGNATURE_ENABLED } from "@/server/subscription/signature/sms-signature";
import {
  startSubscription,
  type StartSubscriptionResult,
} from "@/server/subscription/start-subscription";
import { collectWithSmobilpay } from "@/server/subscription/payment/smobilpay-collector";
import {
  prismaPaymentCheckStore,
  prismaPaymentStore,
} from "@/server/subscription/payment/prisma-payment-store";
import {
  checkPayment,
  type CheckPaymentResult,
} from "@/server/subscription/payment/check-payment";
import { notifyCheckedSubscription } from "@/server/subscription/payment/payment-recovery-service";
import { verifyWithSmobilpay } from "@/server/subscription/payment/smobilpay-verifier";
import {
  startPayment,
  type StartPaymentResult,
} from "@/server/subscription/payment/start-payment";

async function getSignedInUserId(): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return session?.user?.id ?? null;
}

/** The signed-in user (id and email), or null. */
async function getSignedInUser(): Promise<{ id: string; email: string | null } | null> {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  return id ? { id, email: session.user.email ?? null } : null;
}

/** Review of a subscription only if it belongs to this user, otherwise null. */
async function loadOwnedReview(subscriptionId: string, userId: string) {
  const subscription = await loadOwnedSubscription(subscriptionId, userId);
  return subscription
    ? buildSubscriptionReview(subscription, getSubscribableProduct(subscription.productId))
    : null;
}

/**
 * Server action called by the "Souscrire" button.
 * Public endpoint: anyone can call it with any values, so both
 * parameters are treated as unknown and checked on the server.
 */
export async function startSubscriptionAction(
  productId: unknown,
  selection: unknown,
): Promise<StartSubscriptionResult> {
  return startSubscription(
    {
      getSignedInUserId,
      runExclusively: runSubscriptionCreation,
      findSubscribableProduct: getSubscribableProduct,
      now: () => new Date(),
    },
    { productId, selection },
  );
}

/**
 * Server action called by "Modifier mes choix".
 * Public endpoint: both parameters are unknown and checked on the server;
 * only the owner can change the choice, and only before signing.
 */
export async function changeSubscriptionChoiceAction(
  subscriptionId: unknown,
  selection: unknown,
): Promise<ChangeChoiceResult> {
  return changeSubscriptionChoice(
    {
      getSignedInUserId,
      findOwnedProductId: async (id, userId) =>
        (await loadOwnedSubscription(id, userId))?.productId ?? null,
      findSubscribableProduct: getSubscribableProduct,
      runExclusively: runSubscriptionCreation,
    },
    { subscriptionId, selection },
  );
}

/**
 * Server action called by the "insured persons" form.
 * Public endpoint: every parameter is unknown and checked on the server;
 * only the owner of the subscription can save, and only before signing.
 */
export async function saveSubscriptionPersonsAction(
  subscriptionId: unknown,
  persons: unknown,
  beneficiaries: unknown,
): Promise<SavePersonsResult> {
  return saveSubscriptionPersons(
    {
      store: prismaPersonsStore,
      getSignedInUserId,
      findSubscribableProduct: getSubscribableProduct,
      today: () => new Date(),
    },
    { subscriptionId, persons, beneficiaries },
  );
}

/**
 * Server action called by "Recevoir mon code de signature".
 * Public endpoint: both parameters are unknown and checked on the server;
 * only the owner can ask, for a subscription ready to sign.
 * Closed while the SMS signature is off: no SMS can be sent.
 */
export async function requestSignatureCodeAction(
  subscriptionId: unknown,
  consents: unknown,
): Promise<RequestSignatureCodeResult> {
  if (!SMS_SIGNATURE_ENABLED) {
    return { ok: false, error: "SMS_DISABLED" };
  }
  return requestSignatureCode(
    {
      getSignedInUserId,
      loadOwnedReview,
      store: prismaChallengeStore,
      sendSms: (sms) =>
        sendSms(sms, {
          environment: process.env.NODE_ENV,
          log: (message) => console.info(message),
        }),
      newChallengeId: randomUUID,
      generateCode: generateSignatureCode,
      now: () => new Date(),
      secret: getSignatureCodeSecret(),
    },
    { subscriptionId, consents },
  );
}
/**
 * Server action called by "Signer ma demande".
 * Public endpoint: every parameter is unknown and checked on the server;
 * only the owner can sign what the page showed. The server decides whether
 * the last code sent is needed: while it is, no signature works without it.
 */
export async function signSubscriptionAction(
  subscriptionId: unknown,
  code: unknown,
  consents: unknown,
  reviewHash: unknown,
): Promise<SignSubscriptionResult> {
  return signSubscription(
    {
      getSignedInUserId,
      loadOwnedReview,
      store: prismaSignatureStore,
      now: () => new Date(),
      verification: SMS_SIGNATURE_ENABLED
        ? { method: "SMS", secret: getSignatureCodeSecret() }
        : { method: "SIMPLE" },
      ipAddress: readClientIp(await headers()),
    },
    { subscriptionId, code, consents, reviewHash },
  );
}

/**
 * Server action called by "Payer".
 * Public endpoint: every parameter is unknown and checked on the server.
 * The amount is read from the database: the browser cannot change it.
 */
export async function startPaymentAction(
  subscriptionId: unknown,
  channel: unknown,
  paymentPhone: unknown,
): Promise<StartPaymentResult> {
  return startPayment(
    {
      getSignedInUser,
      findSubscribableProduct: getSubscribableProduct,
      store: prismaPaymentStore,
      collect: collectWithSmobilpay,
      newPaymentId: randomUUID,
    },
    { subscriptionId, channel, paymentPhone },
  );
}

/**
 * Server action called by the payment page to follow a payment.
 * Public endpoint: the id is unknown and checked on the server.
 * The browser only receives a state; Smobilpay is asked by the server.
 * Paid, or to be checked by a person: the emails leave after the answer.
 */
export async function checkPaymentAction(subscriptionId: unknown): Promise<CheckPaymentResult> {
  const result = await checkPayment(
    {
      getSignedInUserId,
      store: prismaPaymentCheckStore,
      verify: verifyWithSmobilpay,
      now: () => new Date(),
    },
    { subscriptionId },
  );
  // "ok" means that the id is valid and belongs to the signed-in customer.
  if (
    result.ok &&
    typeof subscriptionId === "string" &&
    (result.state === "PAID" || result.state === "REVIEW")
  ) {
    after(() => notifyCheckedSubscription(subscriptionId));
  }
  return result;
}
