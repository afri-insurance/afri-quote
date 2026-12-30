"use server";

import { after } from "next/server";

import { getClaimsAlertEmail } from "@/lib/env/server";
import { renderClaim } from "@/server/claims/render-claim";
import { sendClaim, type SendClaimResult } from "@/server/claims/send-claim";
import { sendMail } from "@/server/email/send-mail";
import { AFRI_INSURANCE } from "@/server/subscription/receipt/company";
import { readLogo } from "@/server/subscription/receipt/render-receipt";
import { describeError } from "@/server/travel/describe-error";

/**
 * Server action called by the claim declaration form.
 * Public endpoint, without sign-in: the data is unknown and checked on the
 * server, and the declaration only ever goes to our own claims team. The address typed
 * by the customer only gets a short acknowledgment.
 */
export async function submitClaimAction(data: unknown): Promise<SendClaimResult> {
  return sendClaim(
    {
      to: getClaimsAlertEmail(),
      sendMail,
      renderPdf: renderClaim,
      readLogo: () => readLogo(AFRI_INSURANCE),
      defer: after,
      now: () => new Date(),
      describeError,
      logError: (message) => console.error(message),
    },
    data,
  );
}
