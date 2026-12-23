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

/** Everything saved when the customer signs. */
export interface CompletedSignature {
  subscriptionId: string;
  userId: string;
  challengeId: string;
  phone: string;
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
   * In one transaction: marks the code as used, saves the proof of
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
  /** Secret key used to hash the codes. */
  secret: string;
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
 * Signs a subscription with the SMS code.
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

  const challenge = await dependencies.store.findLatestChallenge(subscriptionId);
  if (challenge === null) {
    return { ok: false, error: "NO_CODE" };
  }
  // The phone changed after the code was sent: a new code is needed.
  if (challenge.phone !== review.persons[0]?.phone) {
    return { ok: false, error: "NO_CODE" };
  }

  const check = checkSignatureCode(
    challenge,
    input.code,
    dependencies.now(),
    dependencies.secret,
  );
  if (!check.ok) {
    if (check.error === "WRONG_CODE") {
      await dependencies.store.recordFailedAttempt(challenge.id);
    }
    return check;
  }

  const saved = await dependencies.store.completeSignature({
    subscriptionId,
    userId,
    challengeId: challenge.id,
    phone: challenge.phone,
    consentsVersion: SIGNATURE_CONSENTS_VERSION,
    acceptedConsents: SIGNATURE_CONSENTS.map((consent) => consent.id),
    contentHash,
  });
  if (!saved) {
    return { ok: false, error: "CONFLICT" };
  }

  return { ok: true };
}