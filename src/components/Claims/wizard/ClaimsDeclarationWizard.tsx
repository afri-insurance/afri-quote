"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { submitClaimAction } from "@/actions/claims.actions";
import { ClaimsFormStep1 } from "@/components/Claims/sections/ClaimsFormStep1";
import { ClaimsFormStep2 } from "@/components/Claims/sections/ClaimsFormStep2";
import { TrapField } from "@/components/Claims/sections/TrapField";
import { appendBotCheck } from "@/lib/claims/bot-check";
import { buildClaimFormData } from "@/lib/claims/claim-form-data";
import { CLAIMS_FLOW_STEP } from "@/lib/constants/claims-flow";
import { QUOTE_PORTAL_SUPPORT } from "@/lib/constants/quote-portal";
import {
  EMPTY_CLAIMS_FORM,
  type ClaimsDeclarationFormData,
} from "@/types/claims";

interface ClaimsDeclarationWizardProps {
  step: number;
  onStepChange: (step: number) => void;
}

const ERROR_MESSAGES = {
  INVALID_DATA:
    "Votre déclaration n'a pas été envoyée. Vérifiez votre téléphone, le nom de l'assuré, la date et le lieu du sinistre.",
  NOT_SENT: "Votre déclaration n'a pas pu être envoyée. Vos informations sont toujours là : réessayez.",
} as const;

export function ClaimsDeclarationWizard({
  step,
  onStepChange,
}: ClaimsDeclarationWizardProps) {
  const [form, setForm] = useState<ClaimsDeclarationFormData>(EMPTY_CLAIMS_FORM);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<keyof typeof ERROR_MESSAGES | null>(null);
  const [omittedFiles, setOmittedFiles] = useState<string[]>([]);

  const trapRef = useRef<HTMLInputElement>(null);
  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  const updateForm = (patch: Partial<ClaimsDeclarationFormData>) => {
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const handleSubmit = async () => {
    // Read now: preparing the photos takes time, which is not time spent by the customer.
    const botCheck = {
      trap: trapRef.current?.value ?? "",
      elapsedMs: performance.now() - shownAt.current,
    };
    setIsSubmitting(true);
    setError(null);
    try {
      const data = await buildClaimFormData(form);
      appendBotCheck(data, botCheck);
      const result = await submitClaimAction(data);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOmittedFiles(result.omittedFiles);
      setSubmitted(true);
      toast.success("Votre déclaration de sinistre a été envoyée.");
    } catch {
      setError("NOT_SENT");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="rounded-lg border border-gray-200/80 bg-white px-6 py-12 text-center shadow-sm">
        <h2 className="mb-3 text-2xl font-bold text-brand-primary">
          Déclaration envoyée
        </h2>
        <p className="mx-auto max-w-md text-sm text-gray-600">
          Merci. Notre équipe a bien reçu votre déclaration et vous recontactera
          sous 24 h ouvrées.
        </p>
        {omittedFiles.length > 0 && (
          <p role="alert" className="mx-auto mt-3 max-w-md text-sm text-red-600">
            Ces pièces n&apos;ont pas pu être jointes : {omittedFiles.join(", ")}. Envoyez-les à{" "}
            <a href={`mailto:${QUOTE_PORTAL_SUPPORT.email}`} className="font-semibold underline">
              {QUOTE_PORTAL_SUPPORT.email}
            </a>
            .
          </p>
        )}
        <button
          type="button"
          className="mt-6 rounded-lg bg-brand-primary px-6 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          onClick={() => {
            setForm(EMPTY_CLAIMS_FORM);
            onStepChange(CLAIMS_FLOW_STEP.INFO);
            setSubmitted(false);
          }}
        >
          Nouvelle déclaration
        </button>
      </div>
    );
  }

  return (
    <>
      <TrapField ref={trapRef} />
      {step === CLAIMS_FLOW_STEP.INFO ? (
        <ClaimsFormStep1
          form={form}
          onChange={updateForm}
          onNext={() => onStepChange(CLAIMS_FLOW_STEP.DETAILS)}
        />
      ) : (
        <ClaimsFormStep2
          form={form}
          onChange={updateForm}
          onBack={() => onStepChange(CLAIMS_FLOW_STEP.INFO)}
          onSubmit={handleSubmit}
          isSubmitting={isSubmitting}
        />
      )}
      {error && step === CLAIMS_FLOW_STEP.DETAILS && (
        <p role="alert" className="mt-4 text-sm text-red-600">
          {ERROR_MESSAGES[error]} Si le problème continue, appelez le{" "}
          <span className="font-semibold">{QUOTE_PORTAL_SUPPORT.phone}</span> ou écrivez à{" "}
          <a href={`mailto:${QUOTE_PORTAL_SUPPORT.email}`} className="font-semibold underline">
            {QUOTE_PORTAL_SUPPORT.email}
          </a>
          .
        </p>
      )}
    </>
  );
}
