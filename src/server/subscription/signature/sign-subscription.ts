import {
  hasAcceptedAllConsents,
  SIGNATURE_CONSENTS,
  SIGNATURE_CONSENTS_VERSION,
} from "@/lib/subscription/signature-consents";

import type { BuildReviewResult } from "../review/build-review";
import { computeReviewHash } from "../review/review-hash";
import {
  checkSignatureCode,
  type SignatureChallengeState,
} from "./signature-code";

/** Longest id accepted (size of the database column). */
const MAX_ID_LENGTH = 191;

/** The last code sent for a subscription. */
export interface LatestChallenge extends SignatureChallengeState {
  /** Phone the code was sent to. */
  phone: string;
}

export type SignatureMethod = "SMS" | "SIMPLE";

/** Everything saved when the customer signs. */
export interface CompletedSignature {
  subscriptionId: string;
  userId: string;
  /** "SMS" with the code used, "SIMPLE" without any. */
  method: SignatureMethod;
  challengeId: string | null;
  phone: string;
  signerName: string;
  ipAddress: string | null;
  documentVersion: string;
  generalTermsVersion: string;
  consentsVersion: string;
  acceptedConsents: string[];
  /** Fingerprint of what was signed (see review-hash.ts). */
  contentHash: string;
}

/**
 * Where signature codes and signatures are read and saved.
 * The real implementation uses the database (prisma-signature-store.ts).
 */
export interface SignatureStore {
  /** The last code sent for this subscription, or null if none. */
  findLatestChallenge(subscriptionId: string): Promise<LatestChallenge | null>;
  /** Counts one wrong code for this challenge. */
  recordFailedAttempt(challengeId: string): Promise<void>;
  /**
   * In one transaction: marks the code (if any) as used, saves the proof of
   * signature and moves the subscription from DETAILS_COMPLETED to SIGNED.
   * Returns false (and saves nothing) if something changed in the meantime.
   */
  completeSignature(signature: CompletedSignature): Promise<boolean>;
}

export interface SignSubscriptionDependencies {
  getSignedInUserId: () => Promise<string | null>;
  /** Review of the subscription only if it belongs to this user, otherwise null. */
  loadOwnedReview: (
    subscriptionId: string,
    userId: string,
  ) => Promise<BuildReviewResult | null>;
  store: SignatureStore;
  now: () => Date;
  /** Set by the server (see sms-signature.ts), never by the browser. */
  verification:
    | { method: "SMS"; /** Secret key used to hash the codes. */ secret: string }
    | { method: "SIMPLE" };
  /** IP address of the customer, null if unknown. */
  ipAddress: string | null;
}

export type SignSubscriptionResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "NOT_SIGNED_IN"
        | "NOT_FOUND"
        | "NOT_READY"
        | "INVALID_DATA"
        | "CONSENTS_REQUIRED"
        | "REVIEW_CHANGED"
        | "NO_CODE"
        | "INVALID_FORMAT"
        | "EXPIRED"
        | "LOCKED"
        | "USED"
        | "CONFLICT";
    }
  | { ok: false; error: "WRONG_CODE"; attemptsLeft: number };

/**
 * Signs a subscription, with the SMS code or with one click.
 * The customer signs exactly what the page showed: the page sends back
 * the fingerprint of its review, and the server checks it is still the same.
 */
export async function signSubscription(
  dependencies: SignSubscriptionDependencies,
  input: {
    subscriptionId: unknown;
    code: unknown;
    consents: unknown;
    reviewHash: unknown;
  },
): Promise<SignSubscriptionResult> {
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
  const { review } = result;

  if (!hasAcceptedAllConsents(input.consents)) {
    return { ok: false, error: "CONSENTS_REQUIRED" };
  }

  // The data changed since the page was shown (e.g. edited in another tab):
  // the customer must see the new review before signing it.
  const contentHash = computeReviewHash(review, SIGNATURE_CONSENTS_VERSION);
  if (input.reviewHash !== contentHash) {
    return { ok: false, error: "REVIEW_CHANGED" };
  }

  const signer = review.persons[0];
  if (!signer?.phone) {
    return { ok: false, error: "INVALID_DATA" };
  }

  let challengeId: string | null = null;
  if (dependencies.verification.method === "SMS") {
    const check = await checkLatestCode(
      dependencies,
      dependencies.verification.secret,
      { subscriptionId, phone: signer.phone, code: input.code },
    );
    if (!check.ok) {
      return check;
    }
    challengeId = check.challengeId;
  }

  const saved = await dependencies.store.completeSignature({
    subscriptionId,
    userId,
    method: dependencies.verification.method,
    challengeId,
    phone: signer.phone,
    signerName: `${signer.firstName} ${signer.lastName}`,
    ipAddress: dependencies.ipAddress,
    documentVersion: review.documents.proposalVersion,
    generalTermsVersion: review.documents.generalTermsVersion,
    consentsVersion: SIGNATURE_CONSENTS_VERSION,
    acceptedConsents: SIGNATURE_CONSENTS.map((consent) => consent.id),
    contentHash,
  });
  if (!saved) {
    return { ok: false, error: "CONFLICT" };
  }

  return { ok: true };
}

type CheckLatestCodeResult =
  | { ok: true; challengeId: string }
  | Extract<SignSubscriptionResult, { ok: false }>;

/** Checks the code typed against the last one sent, and counts a wrong one. */
async function checkLatestCode(
  dependencies: Pick<SignSubscriptionDependencies, "store" | "now">,
  secret: string,
  input: { subscriptionId: string; phone: string; code: unknown },
): Promise<CheckLatestCodeResult> {
  const challenge = await dependencies.store.findLatestChallenge(input.subscriptionId);
  // No code, or the phone changed after it was sent: a new code is needed.
  if (challenge === null || challenge.phone !== input.phone) {
    return { ok: false, error: "NO_CODE" };
  }
  const check = checkSignatureCode(challenge, input.code, dependencies.now(), secret);
  if (!check.ok) {
    if (check.error === "WRONG_CODE") {
      await dependencies.store.recordFailedAttempt(challenge.id);
    }
    return check;
  }
  return { ok: true, challengeId: challenge.id };
}
