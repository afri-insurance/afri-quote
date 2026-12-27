"use server";

import { actionFail, actionOk } from "@/lib/http/action-result";
import { sendAuthEmail } from "@/server/auth/auth-mailer";
import { findAccount } from "@/server/auth/find-account";
import { createPasswordLink } from "@/server/auth/password-link";
import { requestSignUp } from "@/server/auth/request-sign-up";
import { describeError } from "@/server/travel/describe-error";
import type { ActionResult } from "@/types/action-result";

const LINK_VALIDITY_MS = 60 * 60 * 1000;

/** Sends the email that starts the creation of an account. */
export async function requestSignUpAction(
  email: unknown,
  callbackUrl: unknown,
): Promise<ActionResult<null>> {
  try {
    const result = await requestSignUp(
      { email, callbackUrl },
      {
        baseUrl: process.env.NEXTAUTH_URL ?? "http://localhost:3000",
        findAccount,
        createLink: (to, params) =>
          createPasswordLink(to, { validityMs: LINK_VALIDITY_MS, params }),
        sendMail: sendAuthEmail,
      },
    );
    return result === "SENT"
      ? actionOk(null)
      : actionFail("INVALID_EMAIL", "Adresse email invalide.");
  } catch (error) {
    console.error(`[sign-up] The email could not be sent. ${describeError(error)}`);
    return actionFail("EMAIL_ERROR", "Impossible d'envoyer l'email. Réessayez plus tard.");
  }
}
