import { hasAcceptedAllConsents } from "@/lib/subscription/signature-consents";

import type { BuildReviewResult } from "../review/build-review";
import { checkSendLimit, SIGNATURE_CODE_SEND_WINDOW_MS } from "./send-limit";
import { hashSignatureCode, SIGNATURE_CODE_TTL_MS } from "./signature-code";

/** Longest id accepted (size of the database column). */
const MAX_ID_LENGTH = 191;

/** A code ready to be saved (only its hash, never the code). */
export interface NewSignatureChallenge {
  id: string;
  subscriptionId: string;
  codeHash: string;
  phone: string;
  expiresAt: Date;
}

/**
 * Where signature codes are read and saved.
 * The real implementation uses the database (prisma-challenge-store.ts).
 */
export interface SignatureChallengeStore {
  /** When this subscription's codes were sent, since `since`. */
  listSentAt(subscriptionId: string, since: Date): Promise<Date[]>;
  create(challenge: NewSignatureChallenge): Promise<void>;
}

export interface RequestSignatureCodeDependencies {
  getSignedInUserId: () => Promise<string | null>;
  /** Review of the subscription only if it belongs to this user, otherwise null. */
  loadOwnedReview: (
    subscriptionId: string,
    userId: string,
  ) => Promise<BuildReviewResult | null>;
  store: SignatureChallengeStore;
  sendSms: (sms: { to: string; text: string }) => Promise<void>;
  newChallengeId: () => string;
  generateCode: () => string;
  now: () => Date;
  /** Secret key used to hash the codes. */
  secret: string;
}

export type RequestSignatureCodeResult =
  | { ok: true; phoneMasked: string; expiresInSeconds: number }
  | {
      ok: false;
      error:
        | "NOT_SIGNED_IN"
        | "NOT_FOUND"
        | "NOT_READY"
        | "INVALID_DATA"
        | "CONSENTS_REQUIRED"
        | "SMS_FAILED"
        | "SMS_DISABLED";
    }
  | { ok: false; error: "TOO_MANY_REQUESTS"; retryAfterSeconds: number };

/** Text of the SMS. The code is the only personal element. */
export function buildSignatureSms(code: string): string {
  const minutes = SIGNATURE_CODE_TTL_MS / 60_000;
  return `Afri Insurance : votre code de signature est ${code}. Valable ${minutes} minutes. Ne le communiquez à personne.`;
}

/**
 * Creates a signature code and sends it by SMS to the policyholder.
 * Only the owner can ask, once the consents are accepted, within the
 * send limit. The database only receives a hash of the code.
 */
export async function requestSignatureCode(
  dependencies: RequestSignatureCodeDependencies,
  input: { subscriptionId: unknown; consents: unknown },
): Promise<RequestSignatureCodeResult> {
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
  const result = await dependencies.loadOwnedReview(subscriptionId, userId);
  if (result === null) {
    return { ok: false, error: "NOT_FOUND" };
  }
  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  // The browser only helps: the server checks the consents again.
  if (!hasAcceptedAllConsents(input.consents)) {
    return { ok: false, error: "CONSENTS_REQUIRED" };
  }

  const now = dependencies.now();
  const sentAt = await dependencies.store.listSentAt(
    subscriptionId,
    new Date(now.getTime() - SIGNATURE_CODE_SEND_WINDOW_MS),
  );
  const limit = checkSendLimit(sentAt, now);
  if (!limit.ok) {
    return {
      ok: false,
      error: "TOO_MANY_REQUESTS",
      retryAfterSeconds: limit.retryAfterSeconds,
    };
  }

  // The review puts the policyholder first and checks the phone.
  const phone = result.review.persons[0]?.phone;
  if (!phone) {
    return { ok: false, error: "INVALID_DATA" };
  }

  const code = dependencies.generateCode();
  const id = dependencies.newChallengeId();
  await dependencies.store.create({
    id,
    subscriptionId,
    codeHash: hashSignatureCode(code, id, dependencies.secret),
    phone,
    expiresAt: new Date(now.getTime() + SIGNATURE_CODE_TTL_MS),
  });

  try {
    await dependencies.sendSms({ to: phone, text: buildSignatureSms(code) });
  } catch {
    return { ok: false, error: "SMS_FAILED" };
  }

  return {
    ok: true,
    phoneMasked: result.review.signaturePhoneMasked,
    expiresInSeconds: SIGNATURE_CODE_TTL_MS / 1000,
  };
}