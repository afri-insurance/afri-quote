import Button from "@/components/ui/button/Button";
import {
  BENEFICIARIES_TITLE,
  beneficiaryErrorMessage,
} from "@/lib/subscription/beneficiary-form-text";
import {
  MAX_BENEFICIARIES,
  parseShare,
  type BeneficiaryError,
  type BeneficiaryField,
} from "@/server/subscription/beneficiaries/validate-beneficiaries";

import { FormField } from "./FormField";

/** What the customer types, before any check. */
export type BeneficiaryValues = Record<BeneficiaryField, string>;

export const EMPTY_BENEFICIARY: BeneficiaryValues = {
  fullName: "",
  relationship: "",
  sharePercent: "",
};

const FIELDS: { field: BeneficiaryField; label: string; placeholder: string }[] = [
  { field: "fullName", label: "Nom et prénoms", placeholder: "Nom et prénoms" },
  { field: "relationship", label: "Lien ou qualité", placeholder: "Ex. épouse, fils, frère" },
  { field: "sharePercent", label: "Part (%)", placeholder: "Ex. 50" },
];

interface BeneficiariesFieldsProps {
  values: BeneficiaryValues[];
  errors: BeneficiaryError[];
  onChange: (values: BeneficiaryValues[]) => void;
}

/** Section of the "Vos informations" form. */
export function BeneficiariesFields({ values, errors, onChange }: BeneficiariesFieldsProps) {
  const total = values.reduce((sum, line) => sum + (parseShare(line.sharePercent) ?? 0), 0);
  const formError = errors.find((error) => error.index === null);

  const setField = (index: number, field: BeneficiaryField, value: string) =>
    onChange(values.map((line, i) => (i === index ? { ...line, [field]: value } : line)));

  return (
    <fieldset className="space-y-4 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <legend className="px-1 text-lg font-bold text-brand-secondary">
        {BENEFICIARIES_TITLE}
      </legend>
      <p className="text-sm text-gray-600">
        Désignez au moins une personne, {MAX_BENEFICIARIES} au maximum. La somme des parts
        doit faire 100 %.
      </p>

      {values.map((line, index) => (
        <div key={index} className="space-y-3 border-t border-gray-100 pt-4">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm font-semibold">Bénéficiaire {index + 1}</p>
            {/* At least one beneficiary is required. */}
            {values.length > 1 && (
              <button
                type="button"
                onClick={() => onChange(values.filter((_, i) => i !== index))}
                aria-label={`Retirer le bénéficiaire ${index + 1}`}
                className="text-sm font-semibold text-brand-primary underline"
              >
                Retirer
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {FIELDS.map(({ field, label, placeholder }) => {
              const error = errors.find((e) => e.index === index && e.field === field);
              return (
                <FormField
                  key={field}
                  id={`beneficiary-${index}-${field}`}
                  label={label}
                  placeholder={placeholder}
                  autoComplete="off"
                  inputMode={field === "sharePercent" ? "numeric" : undefined}
                  value={line[field]}
                  onChange={(event) => setField(index, field, event.target.value)}
                  errorMessage={error && beneficiaryErrorMessage(error.code)}
                  required
                />
              );
            })}
          </div>
        </div>
      ))}

      {values.length > 0 && (
        <p className="text-sm text-gray-600">
          Total des parts : <strong>{total} %</strong> (il doit faire 100 %)
        </p>
      )}
      {formError && (
        <p role="alert" className="text-sm text-red-600">
          {beneficiaryErrorMessage(formError.code)}
        </p>
      )}
      {values.length < MAX_BENEFICIARIES && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange([...values, EMPTY_BENEFICIARY])}
        >
          Ajouter un bénéficiaire
        </Button>
      )}
    </fieldset>
  );
}
