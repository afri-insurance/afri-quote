import "server-only";

import axios from "axios";

import { readAxiosFeCode } from "@/lib/http/axios-error-body";
import { describeError } from "@/server/travel/describe-error";
import { smobilpayService } from "@/services/smobilpay.service";

/** A code, never a sentence: no spaces, and no run of digits as long as a phone number. */
const SAFE_CODE = /^(?!.*\d{7})[\w.-]{1,60}$/;

function readHttpStatus(error: unknown): number | undefined {
  const cause = error instanceof Error ? error.cause : undefined;
  return axios.isAxiosError(cause) ? cause.response?.status : undefined;
}

/**
 * True only if Smobilpay refused the request AND knows no payment with our id
 * (for example: number not accepted, amount too low).
 */
export async function wasRefused(error: unknown, reference: string): Promise<boolean> {
  const status = readHttpStatus(error);
  if (status == null || status < 400 || status >= 500 || status === 408) {
    return false;
  }
  try {
    const transactions = await smobilpayService.verifyTx({ trid: reference });
    return transactions.length === 0;
  } catch {
    return false;
  }
}

/**
 * Logs why a payment request failed. Only the fields below are written: never
 * the phone, name or email, nor Smobilpay's message, which can repeat them.
 */
export function logCollectError(
  step: "quote" | "collect",
  payment: { reference: string; channel: string; amount: number },
  error: unknown,
): void {
  const code = readAxiosFeCode(error);
  const details = [
    `channel=${payment.channel}`,
    `amount=${payment.amount}`,
    `status=${readHttpStatus(error) ?? "none"}`,
    `code=${code && SAFE_CODE.test(code) ? code : "none"}`,
    `cause=${describeError(error).replace(/\d{7,}/g, "***")}`,
  ];
  console.error(
    `[smobilpay] Payment ${payment.reference}: the ${step} step failed. ${details.join(" ")}`,
  );
}
