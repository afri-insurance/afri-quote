"use client";

import { useState } from "react";

import Button from "@/components/ui/button/Button";
import type { SignatureConsent } from "@/lib/subscription/signature-consents";

interface SignatureConsentFormProps {
  consents: readonly SignatureConsent[];
  /** Phone that will receive the code, e.g. "+237 6•• •• •• 56". */
  phoneMasked: string;
}

/**
 * Consents to accept before signing. The button sends the SMS code (step E3).
 * The server checks the consents again: this form is only a convenience.
 */
export function SignatureConsentForm({ consents, phoneMasked }: SignatureConsentFormProps) {
  const [accepted, setAccepted] = useState<ReadonlySet<string>>(new Set());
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
      <p className="text-sm text-gray-600">
        Pour signer, nous enverrons un code par SMS au {phoneMasked}.
      </p>
      <Button
        type="button"
        variant="primary"
        disabled={!allAccepted}
        className="w-full rounded-lg px-6 py-3 font-semibold sm:w-auto"
      >
        Recevoir mon code de signature
      </Button>
    </section>
  );
}