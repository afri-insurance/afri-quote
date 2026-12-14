"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";

import Button from "@/components/ui/button/Button";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface EmailLinkSignInFormProps {
  /** Page to come back to after clicking the link (already checked). */
  callbackUrl: string;
}

/**
 * Sign-in without password: the customer receives a link by email.
 * The account is created on first use, with a verified email address.
 */
export function EmailLinkSignInForm({ callbackUrl }: EmailLinkSignInFormProps) {
  const [email, setEmail] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setErrorMessage("Adresse email invalide.");
      return;
    }

    setIsSending(true);
    try {
      const result = await signIn("email", {
        email: cleanEmail,
        callbackUrl,
        redirect: false,
      });
      if (result?.error) {
        setErrorMessage(
          "Impossible d'envoyer le lien pour le moment. Merci de réessayer.",
        );
        return;
      }
      setSentTo(cleanEmail);
    } catch {
      setErrorMessage(
        "Impossible d'envoyer le lien pour le moment. Merci de réessayer.",
      );
    } finally {
      setIsSending(false);
    }
  };

  if (sentTo) {
    return (
      <div className="rounded-lg border border-green-200 bg-green-50 p-3">
        <p className="text-sm text-green-700">
          Un lien de connexion a été envoyé à{" "}
          <span className="font-semibold">{sentTo}</span>. Ouvrez votre boîte
          mail et cliquez sur le lien pour continuer.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <label
        htmlFor="email-link"
        className="block text-sm font-medium text-gray-700 dark:text-gray-300"
      >
        Pas encore de compte ? Recevez un lien de connexion par email
      </label>
      <input
        id="email-link"
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="vous@exemple.com"
        autoComplete="email"
        className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm outline-none transition-colors placeholder:text-gray-400 focus:border-brand-500 focus:ring-1 focus:ring-brand-500 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
      />
      {errorMessage && (
        <p role="alert" className="text-xs text-red-500">
          {errorMessage}
        </p>
      )}
      <Button
        type="submit"
        variant="outline"
        size="sm"
        className="w-full"
        disabled={isSending}
      >
        {isSending ? "Envoi…" : "Recevoir un lien de connexion"}
      </Button>
    </form>
  );
}