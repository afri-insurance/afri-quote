import { getSafeCallbackUrl } from "@/lib/auth/safe-callback-url";

import type { AuthEmail } from "./auth-mailer";
import { buildAuthEmail } from "./build-auth-email";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Size of the email column in the database. */
const EMAIL_MAX_LENGTH = 191;

export interface ExistingAccount {
  email: string;
  /** False for an account created by a purchase and never activated. */
  canSignIn: boolean;
}

export interface SignUpDependencies {
  baseUrl: string;
  findAccount: (email: string) => Promise<ExistingAccount | null>;
  /** One-time link to the page where the customer chooses a password. */
  createLink: (email: string, params: Record<string, string>) => Promise<string>;
  sendMail: (email: AuthEmail) => Promise<void>;
}

/** No case for an address already used: only its owner is told, by email. */
export type SignUpResult = "SENT" | "INVALID_EMAIL";

/**
 * First step of the sign-up: sends an email to the address given. The account
 * is created later, when the customer opens the link and chooses a password.
 */
export async function requestSignUp(
  input: { email: unknown; callbackUrl: unknown },
  dependencies: SignUpDependencies,
): Promise<SignUpResult> {
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!EMAIL_PATTERN.test(email) || email.length > EMAIL_MAX_LENGTH) {
    return "INVALID_EMAIL";
  }
  const callbackUrl = getSafeCallbackUrl(
    typeof input.callbackUrl === "string" ? input.callbackUrl : null,
  );

  const account = await dependencies.findAccount(email);
  if (account?.canSignIn) {
    const params = new URLSearchParams({ callbackUrl });
    await dependencies.sendMail(
      buildAccountExistsEmail(
        account.email,
        `${dependencies.baseUrl}/auth/signin?${params.toString()}`,
      ),
    );
    return "SENT";
  }

  const to = account?.email ?? email;
  const link = await dependencies.createLink(to, { signup: "1", callbackUrl });
  await dependencies.sendMail(buildSignUpEmail(to, link));
  return "SENT";
}

function buildSignUpEmail(to: string, link: string): AuthEmail {
  return buildAuthEmail({
    to,
    subject: "Créez votre compte – Afri Insurance",
    message:
      "Vous avez demandé à créer un compte Afri Insurance. Confirmez votre adresse email et choisissez votre mot de passe :",
    button: "Créer mon compte",
    link,
    note: "Ce lien est valable 1 heure. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.",
  });
}

function buildAccountExistsEmail(to: string, link: string): AuthEmail {
  return buildAuthEmail({
    to,
    subject: "Vous avez déjà un compte – Afri Insurance",
    message:
      "Une création de compte a été demandée avec votre adresse email, mais vous avez déjà un compte. Il vous suffit de vous connecter :",
    button: "Me connecter",
    link,
    note: "Si vous ne connaissez plus votre mot de passe, cliquez sur « Mot de passe oublié ? » sur la page de connexion. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.",
  });
}
