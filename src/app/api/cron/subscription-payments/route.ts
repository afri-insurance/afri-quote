import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

import { getSubscriptionAlertEmail } from "@/lib/env/server";
import { paymentRecoveryDependencies } from "@/server/subscription/payment/payment-recovery-service";
import { findOpenSubscriptionPaymentIds } from "@/server/subscription/payment/prisma-payment-recovery-store";
import {
  advanceSubscriptionPayment,
  notifySubscriptionPayment,
} from "@/server/subscription/payment/process-payment";
import { recoverSubscriptionPayments } from "@/server/subscription/payment/recover-payments";
import { describeError } from "@/server/travel/describe-error";

/** Longest run allowed by the host, in seconds. */
export const maxDuration = 120;
/** No new payment is started after this time. */
const START_LIMIT_MS = 50_000;
const MAX_PAYMENTS = 25;

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Only the scheduler knows CRON_SECRET. Without it, the route is closed. */
function isScheduler(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  const received = request.headers.get("authorization");
  if (!secret || !received) return false;
  return timingSafeEqual(sha256(received), sha256(`Bearer ${secret}`));
}

/** Called every few minutes by the scheduler to finish the payments left open. */
export async function GET(request: Request) {
  if (!isScheduler(request)) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  try {
    const result = await recoverSubscriptionPayments({
      findOpenPaymentIds: () =>
        findOpenSubscriptionPaymentIds(MAX_PAYMENTS, {
          hasStaffMailbox: getSubscriptionAlertEmail() !== null,
        }),
      advance: (paymentId) => advanceSubscriptionPayment(paymentRecoveryDependencies, paymentId),
      notify: (paymentId) => notifySubscriptionPayment(paymentRecoveryDependencies, paymentId),
      hasTimeLeft: () => Date.now() - startedAt < START_LIMIT_MS,
      logError: (message) => console.error(message),
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error(
      `[subscription] The recovery could not read the payments. ${describeError(error)}`,
    );
    return NextResponse.json({ message: "Unavailable" }, { status: 503 });
  }
}
