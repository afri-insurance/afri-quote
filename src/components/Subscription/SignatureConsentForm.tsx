"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { requestSignatureCodeAction } from "@/actions/subscription.actions";
import Button from "@/components/ui/button/Button";
import type { SignatureConsent } from "@/lib/subscription/signature-consents";
import { signatureCodeErrorMessage } from "@/lib/subscription/signature-text";

interface SignatureConsentFormProps {
  subscriptionId: string;
  consents: readonly SignatureConsent[];
  /** Phone that will receive the code, e.g. "+237 6•• •• •• 56". */
  phoneMasked: string;
}

const UNKNOWN_ERROR =
  "Une erreur est survenue. Merci de réessayer dans quelques instants.";

/**
 * Consents to accept, then sends the SMS signature code.
 * The server checks everything again: this form is only a convenience.
 */
export function SignatureConsentForm({
  subscriptionId,
  consents,
  phoneMasked,
}: SignatureConsentFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [accepted, setAccepted] = useState<ReadonlySet<string>>(new Set());
  const [codeValidMinutes, setCodeValidMinutes] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const allAccepted = consents.every((consent) => accepted.has(consent.id));

  const toggle = (id: string, checked: boolean) => {
    setAccepted((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  };

  const handleRequestCode = () => {
    setError(null);
    startTransition(async () => {
      try {
        const result = await requestSignatureCodeAction(subscriptionId, [...accepted]);
        if (result.ok) {
          setCodeValidMinutes(Math.round(result.expiresInSeconds / 60));
          return;
        }
        if (result.error === "NOT_SIGNED_IN") {
          router.push(
            `/auth/signin?callbackUrl=${encodeURIComponent(window.location.pathname)}`,
          );
          return;
        }
        if (result.error === "NOT_READY") {
          // Already signed or back to draft: the server shows the right step.
          router.refresh();
          return;
        }
        setError(signatureCodeErrorMessage(result));
      } catch {
        setError(UNKNOWN_ERROR);
      }
    });
  };

  return (
    <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <h2 className="text-lg font-bold text-brand-secondary">Vos engagements</h2>
      <div className="space-y-3">
        {consents.map((consent) => (
          <label key={consent.id} className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 shrink-0 accent-brand-primary"
              checked={accepted.has(consent.id)}
              onChange={(event) => toggle(consent.id, event.target.checked)}
            />
            <span>{consent.text}</span>
          </label>
        ))}
      </div>

      {codeValidMinutes === null ? (
        <p className="text-sm text-gray-600">
          Pour signer, nous enverrons un code par SMS au {phoneMasked}.
        </p>
      ) : (
        <p
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
        >
          Un code vous a été envoyé par SMS au {phoneMasked}. Il est valable{" "}
          {codeValidMinutes} minutes.
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      <Button
        type="button"
        variant="primary"
        onClick={handleRequestCode}
        disabled={!allAccepted || isPending}
        className="w-full rounded-lg px-6 py-3 font-semibold sm:w-auto"
      >
        {isPending
          ? "Envoi en cours…"
          : codeValidMinutes === null
            ? "Recevoir mon code de signature"
            : "Renvoyer un code"}
      </Button>
    </section>
  );
}