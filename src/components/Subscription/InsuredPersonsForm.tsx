"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import Button from "@/components/ui/button/Button";
import { saveSubscriptionPersonsAction } from "@/actions/subscription.actions";
import {
  beneficiaryErrorMessage,
  SCHOOL_LABEL,
} from "@/lib/subscription/beneficiary-form-text";
import {
  fieldsForRole,
  personErrorMessage,
} from "@/lib/subscription/person-form-text";
import type { BeneficiaryError } from "@/server/subscription/beneficiaries/validate-beneficiaries";
import type {
  PersonError,
  PersonField,
} from "@/server/subscription/persons/validate-persons";
import type { InsuredRole } from "@/server/subscription/products/types";
import { SMS_SIGNATURE_ENABLED } from "@/server/subscription/signature/sms-signature";

import {
  BeneficiariesFields,
  EMPTY_BENEFICIARY,
  type BeneficiaryValues,
} from "./BeneficiariesFields";
import { FormField } from "./FormField";

/** One block of the form: a person to fill in. */
export interface PersonBlock {
  role: InsuredRole;
  title: string;
  ageHint: string | null;
}

type PersonValues = Record<PersonField, string>;

const EMPTY_PERSON: PersonValues = {
  firstName: "",
  lastName: "",
  birthDate: "",
  birthPlace: "",
  phone: "",
  idDocumentNumber: "",
  taxId: "",
  address: "",
  occupation: "",
};

const FIELD_LABELS: Record<PersonField, string> = {
  firstName: "Prénom",
  lastName: "Nom",
  birthDate: "Date de naissance",
  birthPlace: "Lieu de naissance",
  phone: SMS_SIGNATURE_ENABLED
    ? "Téléphone mobile (reçoit le code de signature)"
    : "Téléphone mobile",
  idDocumentNumber: "N° de CNI ou de passeport",
  taxId: "NIU (Numéro Identifiant Unique), facultatif",
  address: "Adresse",
  occupation: "Profession",
};

const FIELD_INPUT: Record<
  PersonField,
  { type: string; autoComplete: string; placeholder?: string }
> = {
  firstName: { type: "text", autoComplete: "given-name", placeholder: "Ex. Marie" },
  lastName: { type: "text", autoComplete: "family-name", placeholder: "Ex. Ngono" },
  // The browser shows its own date format.
  birthDate: { type: "date", autoComplete: "bday" },
  birthPlace: { type: "text", autoComplete: "off", placeholder: "Ex. Douala" },
  phone: { type: "tel", autoComplete: "tel", placeholder: "+237 6XX XX XX XX" },
  idDocumentNumber: {
    type: "text",
    autoComplete: "off",
    placeholder: "Numéro de votre CNI ou passeport",
  },
  taxId: {
    type: "text",
    autoComplete: "off",
    placeholder: "Numéro Identifiant Unique (facultatif)",
  },
  address: {
    type: "text",
    autoComplete: "address-line1",
    placeholder: "Ex. quartier, ville",
  },
  occupation: {
    type: "text",
    autoComplete: "organization-title",
    placeholder: "Ex. enseignant, commerçant",
  },
};

const UNKNOWN_ERROR =
  "Une erreur est survenue. Merci de réessayer dans quelques instants.";

interface InsuredPersonsFormProps {
  subscriptionId: string;
  blocks: PersonBlock[];
  initialValues: Partial<Record<InsuredRole, Partial<PersonValues>>>;
  /**
   * False when the product has its own beneficiary, who is among the blocks:
   * the form then asks for the school that receives the benefit.
   */
  asksBeneficiaries: boolean;
  initialBeneficiaries: BeneficiaryValues[];
  alreadySaved: boolean;
}

/** Form of the "Vos informations" step. The server checks everything again. */
export function InsuredPersonsForm({
  subscriptionId,
  blocks,
  initialValues,
  asksBeneficiaries,
  initialBeneficiaries,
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
  const [beneficiaries, setBeneficiaries] = useState(
    initialBeneficiaries.length > 0 ? initialBeneficiaries : [EMPTY_BENEFICIARY],
  );
  const [errors, setErrors] = useState<PersonError[]>([]);
  const [beneficiaryErrors, setBeneficiaryErrors] = useState<BeneficiaryError[]>([]);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const setField = (role: InsuredRole, field: PersonField, value: string) => {
    setValues((current) => ({
      ...current,
      [role]: { ...current[role], [field]: value },
    }));
  };

  const changeBeneficiaries = (lines: BeneficiaryValues[]) => {
    // A line was added or removed: the errors no longer point to the right one.
    if (lines.length !== beneficiaries.length) {
      setBeneficiaryErrors([]);
    }
    setBeneficiaries(lines);
  };

  const fieldError = (role: InsuredRole, field: PersonField) =>
    errors.find((error) => error.role === role && error.field === field);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors([]);
    setBeneficiaryErrors([]);
    setGeneralError(null);

    startTransition(async () => {
      try {
        const persons = blocks.map((block) => ({
          role: block.role,
          ...values[block.role],
        }));
        const result = await saveSubscriptionPersonsAction(
          subscriptionId,
          persons,
          beneficiaries,
        );

        if (result.ok) {
          // Saved and checked by the server: go straight to the review step.
          router.push(`/souscription/${encodeURIComponent(subscriptionId)}/signature`);
          return;
        }
        if (result.error === "INVALID_DETAILS") {
          setErrors(result.errors);
          setBeneficiaryErrors(result.beneficiaryErrors);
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
            {block.title}
          </legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fieldsForRole(block.role).map((field) => {
              const id = `${block.role}-${field}`;
              const error = fieldError(block.role, field);
              return (
                <FormField
                  key={field}
                  id={id}
                  label={FIELD_LABELS[field]}
                  {...FIELD_INPUT[field]}
                  value={values[block.role][field]}
                  onChange={(event) => setField(block.role, field, event.target.value)}
                  hint={(field === "birthDate" && block.ageHint) || undefined}
                  errorMessage={error && personErrorMessage(error.code, block.ageHint)}
                  required={field !== "taxId"}
                />
              );
            })}
          </div>
        </fieldset>
      ))}

      {asksBeneficiaries ? (
        <BeneficiariesFields
          values={beneficiaries}
          errors={beneficiaryErrors}
          onChange={changeBeneficiaries}
        />
      ) : (
        <fieldset className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
          <legend className="px-1 text-lg font-bold text-brand-secondary">
            École de l&apos;enfant
          </legend>
          <FormField
            id="school"
            label={SCHOOL_LABEL}
            type="text"
            autoComplete="off"
            placeholder="Ex. Lycée de Bonabéri, Douala"
            value={beneficiaries[0].fullName}
            onChange={(event) =>
              setBeneficiaries([{ ...EMPTY_BENEFICIARY, fullName: event.target.value }])
            }
            hint="La rente est versée directement à cet établissement."
            errorMessage={
              beneficiaryErrors[0] && beneficiaryErrorMessage(beneficiaryErrors[0].code)
            }
            required
          />
        </fieldset>
      )}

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