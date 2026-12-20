/** At least 1 minute between two codes. */
export const SIGNATURE_CODE_RESEND_DELAY_MS = 60 * 1000;
/** At most 3 codes per subscription in 15 minutes. */
export const SIGNATURE_CODE_MAX_SENDS = 3;
export const SIGNATURE_CODE_SEND_WINDOW_MS = 15 * 60 * 1000;

export type SendLimitCheck =
  | { ok: true }
  | { ok: false; retryAfterSeconds: number };

/**
 * Tells whether a new code can be sent, from the times the previous
 * codes of this subscription were sent. Limits SMS costs and abuse.
 */
export function checkSendLimit(sentAt: readonly Date[], now: Date): SendLimitCheck {
  const nowMs = now.getTime();
  const recent = sentAt
    .map((date) => date.getTime())
    .filter((time) => nowMs - time < SIGNATURE_CODE_SEND_WINDOW_MS)
    .sort((a, b) => a - b);

  let allowedAt = nowMs;
  if (recent.length >= SIGNATURE_CODE_MAX_SENDS) {
    allowedAt = Math.max(allowedAt, recent[0] + SIGNATURE_CODE_SEND_WINDOW_MS);
  }
  if (recent.length > 0) {
    allowedAt = Math.max(allowedAt, recent[recent.length - 1] + SIGNATURE_CODE_RESEND_DELAY_MS);
  }

  return allowedAt <= nowMs
    ? { ok: true }
    : { ok: false, retryAfterSeconds: Math.ceil((allowedAt - nowMs) / 1000) };
}