/** An email ready to be sent (the sender is added by the mail transport). */
export interface SignInEmail {
  to: string;
  subject: string;
  text: string;
}

export interface SendSignInLinkDependencies {
  /** Value of NODE_ENV. */
  environment: string | undefined;
  /** Writes a line in the server terminal. */
  log: (message: string) => void;
  /** Sends a real email. */
  sendMail: (email: SignInEmail) => Promise<unknown>;
}

/** Text of the sign-in email. */
export function buildSignInEmail(email: string, url: string): SignInEmail {
  return {
    to: email,
    subject: "Votre lien de connexion – Afri Insurance",
    text: [
      "Bonjour,",
      "",
      "Cliquez sur le lien ci-dessous pour vous connecter à votre espace Afri Insurance :",
      "",
      url,
      "",
      "Ce lien est valable 24 heures et ne peut servir qu'une fois.",
      "Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.",
      "",
      "Cordialement,",
      "L'équipe Afri Insurance",
    ].join("\n"),
  };
}

/**
 * Sends the sign-in link by email.
 *
 * On a developer's computer only (NODE_ENV = "development"), the link is
 * written in the terminal instead, so sign-in can be tested without a
 * mailbox. In any other environment, a real email is sent and the link
 * is never written anywhere.
 */
export async function sendSignInLink(
  request: { email: string; url: string },
  dependencies: SendSignInLinkDependencies,
): Promise<void> {
  if (dependencies.environment === "development") {
    dependencies.log(
      `[DEV ONLY] Sign-in link for ${request.email}:\n${request.url}`,
    );
    return;
  }

  await dependencies.sendMail(buildSignInEmail(request.email, request.url));
}