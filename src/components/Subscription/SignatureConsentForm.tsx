"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  requestSignatureCodeAction,
  signSubscriptionAction,
} from "@/actions/subscription.actions";
import Button from "@/components/ui/button/Button";
import type { SignatureConsent } from "@/lib/subscription/signature-consents";
import {
  signatureCodeErrorMessage,
  signatureErrorMessage,
} from "@/lib/subscription/signature-text";
import { SMS_SIGNATURE_ENABLED } from "@/server/subscription/signature/sms-signature";

interface SignatureConsentFormProps {
  subscriptionId: string;
  consents: readonly SignatureConsent[];
  /** Phone that will receive the code, e.g. "+237 6•• •• •• 56". */
  phoneMasked: string;
  /** Fingerprint of the review shown on the page (see review-hash.ts). */
  reviewHash: string;
  generalTermsUrl: string;
}

/** Text of a consent, with a link on the words that name the general terms. */
function ConsentText({
  consent,
  generalTermsUrl,
}: {
  consent: SignatureConsent;
  generalTermsUrl: string;
}) {
  const { text, generalTermsLink } = consent;
  if (!generalTermsLink || !text.includes(generalTermsLink)) {
    return <span>{text}</span>;
  }
  const [before, ...after] = text.split(generalTermsLink);
  return (
    <span>
      {before}
      <a
        href={generalTermsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-brand-primary underline"
      >
        {generalTermsLink}
      </a>
      {after.join(generalTermsLink)}
    </span>
  );
}

const UNKNOWN_ERROR =
  "Une erreur est survenue. Merci de réessayer dans quelques instants.";
const REVIEW_CHANGED_MESSAGE =
  "Vos informations ont changé. Merci de les relire avant de signer.";

/**
 * Consents and signature, with an SMS code only while SMS_SIGNATURE_ENABLED is on.
 * The server checks everything again: this form is only a convenience.
 */
export function SignatureConsentForm({
  subscriptionId,
  consents,
  phoneMasked,
  reviewHash,
  generalTermsUrl,
}: SignatureConsentFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [accepted, setAccepted] = useState<ReadonlySet<string>>(new Set());
  const [codeValidMinutes, setCodeValidMinutes] = useState<number | null>(null);
  const [code, setCode] = useState("");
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

  const goToSignIn = () => {
    router.push(`/auth/signin?callbackUrl=${encodeURIComponent(window.location.pathname)}`);
  };

  const handleRequestCode = () => {
    setError(null);
    startTransition(async () => {
      try {
        const result = await requestSignatureCodeAction(subscriptionId, [...accepted]);
        if (result.ok) {
          setCode("");
          setCodeValidMinutes(Math.round(result.expiresInSeconds / 60));
          return;
        }
        if (result.error === "NOT_SIGNED_IN") {
          goToSignIn();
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

  const handleSign = () => {
    setError(null);
    startTransition(async () => {
      try {
        const result = await signSubscriptionAction(
          subscriptionId,
          code,
          [...accepted],
          reviewHash,
        );
        if (result.ok) {
          router.push(`/souscription/${encodeURIComponent(subscriptionId)}/paiement`);
          return;
        }
        if (result.error === "NOT_SIGNED_IN") {
          goToSignIn();
          return;
        }
        if (result.error === "REVIEW_CHANGED") {
          setError(REVIEW_CHANGED_MESSAGE);
          router.refresh();
          return;
        }
        if (result.error === "NOT_READY" || result.error === "CONFLICT") {
          router.refresh();
          return;
        }
        setError(signatureErrorMessage(result));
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
            <ConsentText consent={consent} generalTermsUrl={generalTermsUrl} />
          </label>
        ))}
      </div>

      {!SMS_SIGNATURE_ENABLED ? (
        <p className="text-sm text-gray-600">
          En cliquant sur « Signer ma demande », vous signez électroniquement votre
          demande. La date, l&apos;heure et votre adresse IP sont enregistrées comme
          preuve de votre signature.
        </p>
      ) : codeValidMinutes === null ? (
        <p className="text-sm text-gray-600">
          Pour signer, nous enverrons un code par SMS au {phoneMasked}.
        </p>
      ) : (
        <>
          <p
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
          >
            Un code vous a été envoyé par SMS au {phoneMasked}. Il est valable{" "}
            {codeValidMinutes} minutes.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              handleSign();
            }}
            noValidate
            className="space-y-3"
          >
            <label htmlFor="signature-code" className="block text-sm font-medium">
              Code reçu par SMS
            </label>
            <input
              id="signature-code"
              name="signature-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              className="h-11 w-40 rounded-lg border border-gray-300 px-4 text-lg tracking-[0.4em]"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={!allAccepted || code.length !== 6 || isPending}
              className="w-full rounded-lg px-6 py-3 font-semibold sm:w-auto"
            >
              {isPending ? "Veuillez patienter…" : "Signer ma demande"}
            </Button>
          </form>
        </>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      {SMS_SIGNATURE_ENABLED ? (
        <Button
          type="button"
          variant={codeValidMinutes === null ? "primary" : "outline"}
          onClick={handleRequestCode}
          disabled={!allAccepted || isPending}
          className="w-full rounded-lg px-6 py-3 font-semibold sm:w-auto"
        >
          {isPending && codeValidMinutes === null
            ? "Envoi en cours…"
            : codeValidMinutes === null
              ? "Recevoir mon code de signature"
              : "Renvoyer un code"}
        </Button>
      ) : (
        <Button
          type="button"
          variant="primary"
          onClick={handleSign}
          disabled={!allAccepted || isPending}
          className="w-full rounded-lg px-6 py-3 font-semibold sm:w-auto"
        >
          {isPending ? "Veuillez patienter…" : "Signer ma demande"}
        </Button>
      )}
    </section>
  );
}