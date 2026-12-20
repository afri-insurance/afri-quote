import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const SIGNATURE_CODE_LENGTH = 6;
/** A code is valid for 5 minutes. */
export const SIGNATURE_CODE_TTL_MS = 5 * 60 * 1000;
/** After 5 wrong codes, the code is locked: a new one must be sent. */
export const SIGNATURE_CODE_MAX_ATTEMPTS = 5;

const CODE_PATTERN = /^\d{6}$/;

/** Random 6-digit code from a cryptographic generator, e.g. "004271". */
export function generateSignatureCode(): string {
  return randomInt(0, 10 ** SIGNATURE_CODE_LENGTH)
    .toString()
    .padStart(SIGNATURE_CODE_LENGTH, "0");
}

/**
 * Keyed hash of a code, tied to its challenge.
 * Only this hash is stored: the database never holds a usable code.
 */
export function hashSignatureCode(
  code: string,
  challengeId: string,
  secret: string,
): string {
  return createHmac("sha256", secret).update(`${challengeId}:${code}`).digest("hex");
}

/** What the verification needs to know about a sent code. */
export interface SignatureChallengeState {
  id: string;
  codeHash: string;
  expiresAt: Date;
  /** Wrong codes already typed. */
  attempts: number;
  /** Set once the code has been used to sign. */
  consumedAt: Date | null;
}

export type SignatureCodeCheck =
  | { ok: true }
  | { ok: false; error: "USED" | "EXPIRED" | "LOCKED" | "INVALID_FORMAT" }
  | { ok: false; error: "WRONG_CODE"; attemptsLeft: number };

/**
 * Checks a code typed by the customer. Pure function: the caller
 * records the failed attempt in the database.
 */
export function checkSignatureCode(
  challenge: SignatureChallengeState,
  input: unknown,
  now: Date,
  secret: string,
): SignatureCodeCheck {
  if (challenge.consumedAt !== null) {
    return { ok: false, error: "USED" };
  }
  if (now.getTime() >= challenge.expiresAt.getTime()) {
    return { ok: false, error: "EXPIRED" };
  }
  if (challenge.attempts >= SIGNATURE_CODE_MAX_ATTEMPTS) {
    return { ok: false, error: "LOCKED" };
  }
  if (typeof input !== "string" || !CODE_PATTERN.test(input)) {
    return { ok: false, error: "INVALID_FORMAT" };
  }

  // Constant-time comparison: the answer takes the same time whatever the code.
  const expected = Buffer.from(challenge.codeHash, "hex");
  const actual = Buffer.from(hashSignatureCode(input, challenge.id, secret), "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return {
      ok: false,
      error: "WRONG_CODE",
      attemptsLeft: Math.max(0, SIGNATURE_CODE_MAX_ATTEMPTS - challenge.attempts - 1),
    };
  }
  return { ok: true };
}