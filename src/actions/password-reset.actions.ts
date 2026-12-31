"use server";

import bcrypt from "bcryptjs";

import { prisma } from "@/lib/prisma";
import { getSafeCallbackUrl } from "@/lib/auth/safe-callback-url";
import { actionFail, actionOk } from "@/lib/http/action-result";
import { sendAuthEmail } from "@/server/auth/auth-mailer";
import { buildAuthEmail } from "@/server/auth/build-auth-email";
import { findAccount } from "@/server/auth/find-account";
import { createPasswordLink } from "@/server/auth/password-link";
import { describeError } from "@/server/travel/describe-error";
import type { ActionResult } from "@/types/action-result";

const RESET_LINK_VALIDITY_MS = 60 * 60 * 1000; // 1 heure

// ─── Étape A : Envoi du lien de réinitialisation ──────────────────────────────

/** `callbackUrl`: page the customer goes back to once signed in. */
export async function sendPasswordResetLink(
  email: unknown,
  callbackUrl?: unknown,
): Promise<ActionResult<null>> {
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

  if (!normalizedEmail) {
    return actionFail("INVALID_INPUT", "L'adresse email est requise.");
  }

  try {
    const account = await findAccount(normalizedEmail);
    // Réponse identique qu'il existe ou non (évite l'énumération d'emails).
    if (!account) {
      return actionOk(null);
    }

    const link = await createPasswordLink(account.email, {
      validityMs: RESET_LINK_VALIDITY_MS,
      params: {
        callbackUrl: getSafeCallbackUrl(typeof callbackUrl === "string" ? callbackUrl : null),
      },
    });
    await sendAuthEmail(
      buildAuthEmail({
        to: account.email,
        subject: "Réinitialisation de votre mot de passe – Afri Insurance",
        message:
          "Vous avez demandé un nouveau mot de passe pour votre compte Afri Insurance. Cliquez sur le lien pour le choisir :",
        button: "Choisir mon nouveau mot de passe",
        link,
        note: "Ce lien est valable 1 heure. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.",
      }),
    );
  } catch (error) {
    console.error(`[password-reset] The email could not be sent. ${describeError(error)}`);
    return actionFail("EMAIL_ERROR", "Impossible d'envoyer l'email. Réessayez plus tard.");
  }

  return actionOk(null);
}

// ─── Étape B : Création / réinitialisation du mot de passe ───────────────────

/** Returns the address of the account, so that a new customer can be signed in. */
export async function resetUserPassword(
  token: string,
  newPassword: string,
): Promise<ActionResult<{ email: string }>> {
  if (!token || !newPassword) {
    return actionFail("INVALID_INPUT", "Token ou mot de passe manquant.");
  }

  if (newPassword.length < 8) {
    return actionFail("WEAK_PASSWORD", "Le mot de passe doit contenir au moins 8 caractères.");
  }

  // Vérifie que le token existe et n'est pas expiré
  const record = await prisma.passwordResetToken.findUnique({ where: { token } });

  if (!record || record.expires < new Date()) {
    return actionFail(
      "TOKEN_INVALID",
      "Ce lien est invalide ou expiré. Veuillez faire une nouvelle demande.",
    );
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await prisma.$transaction([
    // Définit le mot de passe et active le compte. S'il n'existe pas encore
    // (inscription), il est créé : le lien reçu prouve que l'adresse est la sienne.
    prisma.user.upsert({
      where: { email: record.email },
      update: { passwordHash, isGuest: false },
      create: {
        email: record.email,
        passwordHash,
        isGuest: false,
        emailVerified: new Date(),
      },
    }),
    // Supprime le token utilisé (usage unique)
    prisma.passwordResetToken.delete({ where: { token } }),
  ]);

  return actionOk({ email: record.email });
}
