"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import Label from "@/components/form/Label";
import Input from "@/components/form/input/InputField";
import Button from "@/components/ui/button/Button";
import { saveSubscriptionPersonsAction } from "@/actions/subscription.actions";
import {
  fieldsForRole,
  personErrorMessage,
  roleTitle,
} from "@/lib/subscription/person-form-text";
import type {
  PersonError,
  PersonField,
} from "@/server/subscription/persons/validate-persons";
import type { InsuredRole } from "@/server/subscription/products/types";
import { SMS_SIGNATURE_ENABLED } from "@/server/subscription/signature/sms-signature";

/** One block of the form: a person to fill in. */
export interface PersonBlock {
  role: InsuredRole;
  ageHint: string | null;
}

type PersonValues = Record<PersonField, string>;

const EMPTY_PERSON: PersonValues = {
  firstName: "",
  lastName: "",
  birthDate: "",
  phone: "",
  idDocumentNumber: "",
};

const FIELD_LABELS: Record<PersonField, string> = {
  firstName: "Prénom",
  lastName: "Nom",
  birthDate: "Date de naissance",
  phone: SMS_SIGNATURE_ENABLED
    ? "Téléphone mobile (reçoit le code de signature)"
    : "Téléphone mobile",
  idDocumentNumber: "N° de CNI ou de passeport",
};

const FIELD_INPUT: Record<PersonField, { type: string; autoComplete: string }> = {
  firstName: { type: "text", autoComplete: "given-name" },
  lastName: { type: "text", autoComplete: "family-name" },
  birthDate: { type: "date", autoComplete: "bday" },
  phone: { type: "tel", autoComplete: "tel" },
  idDocumentNumber: { type: "text", autoComplete: "off" },
};

const UNKNOWN_ERROR =
  "Une erreur est survenue. Merci de réessayer dans quelques instants.";

interface InsuredPersonsFormProps {
  subscriptionId: string;
  blocks: PersonBlock[];
  initialValues: Partial<Record<InsuredRole, Partial<PersonValues>>>;
  alreadySaved: boolean;
}

/** Form of the "Vos informations" step. The server checks everything again. */
export function InsuredPersonsForm({
  subscriptionId,
  blocks,
  initialValues,
  alreadySaved,
}: InsuredPersonsFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [values, setValues] = useState(() =>
    Object.fromEntries(
      blocks.map((block) => [
        block.role,
        { ...EMPTY_PERSON, ...initialValues[block.role] },
      ]),
    ) as Record<InsuredRole, PersonValues>,
  );
  const [errors, setErrors] = useState<PersonError[]>([]);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const setField = (role: InsuredRole, field: PersonField, value: string) => {
    setValues((current) => ({
      ...current,
      [role]: { ...current[role], [field]: value },
    }));
  };

  const fieldError = (role: InsuredRole, field: PersonField) =>
    errors.find((error) => error.role === role && error.field === field);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors([]);
    setGeneralError(null);

    startTransition(async () => {
      try {
        const persons = blocks.map((block) => ({
          role: block.role,
          ...values[block.role],
        }));
        const result = await saveSubscriptionPersonsAction(subscriptionId, persons);

              if (result.ok) {
          // Saved and checked by the server: go straight to the review step.
          router.push(`/souscription/${encodeURIComponent(subscriptionId)}/signature`);
          return;
        }
        if (result.error === "INVALID_PERSONS") {
          setErrors(result.errors);
          const personLevel = result.errors.find((error) => error.field === null);
          if (personLevel) {
            setGeneralError(personErrorMessage(personLevel.code));
          }
          return;
        }
        if (result.error === "PRODUCT_UNAVAILABLE") {
          setGeneralError(
            "Ce produit n'est pas encore disponible à la souscription en ligne.",
          );
          return;
        }
        if (result.error === "NOT_EDITABLE" || result.error === "CONFLICT") {
          // Signed in the meantime, or changed in another tab: show the current state.
          router.refresh();
          return;
        }
        setGeneralError(UNKNOWN_ERROR);
      } catch {
        setGeneralError(UNKNOWN_ERROR);
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {alreadySaved && (
        <p className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          Vos informations sont enregistrées. Vous pouvez encore les modifier
          avant la signature.
        </p>
      )}

      {blocks.map((block) => (
        <fieldset
          key={block.role}
          className="space-y-4 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6"
        >
          <legend className="px-1 text-lg font-bold text-brand-secondary">
            {roleTitle(block.role)}
          </legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fieldsForRole(block.role).map((field) => {
              const id = `${block.role}-${field}`;
              const error = fieldError(block.role, field);
              const hint =
                (error && personErrorMessage(error.code)) ??
                (field === "birthDate" ? block.ageHint : null) ??
                undefined;
              return (
                <div key={field}>
                  <Label htmlFor={id}>{FIELD_LABELS[field]}</Label>
                  <Input
                    id={id}
                    name={id}
                    type={FIELD_INPUT[field].type}
                    autoComplete={FIELD_INPUT[field].autoComplete}
                    value={values[block.role][field]}
                    onChange={(event) =>
                      setField(block.role, field, event.target.value)
                    }
                    error={Boolean(error)}
                    hint={hint ?? undefined}
                    aria-invalid={Boolean(error)}
                    required
                  />
                </div>
              );
            })}
          </div>
        </fieldset>
      ))}

      {generalError && (
        <p role="alert" className="text-sm text-red-600">
          {generalError}
        </p>
      )}

      <Button
        type="submit"
        variant="primary"
        disabled={isPending}
        className="w-full rounded-lg px-6 py-3 font-semibold sm:w-auto"
      >
        {isPending ? "Enregistrement…" : "Valider et continuer"}
      </Button>
    </form>
  );
}