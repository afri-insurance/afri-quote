"use client";

import { useMemo, useState } from "react";
import { GraduationCap } from "lucide-react";

import { EtudesQuoteRecapRow } from "@/components/EtudesQuote/layout/EtudesQuoteRecapRow";
import Label from "@/components/form/Label";
import Select from "@/components/form/Select";
import { QuoteFormSection } from "@/components/Quote/layout/QuoteFormSection";
import { QuoteStepNavigation } from "@/components/Quote/layout/QuoteStepNavigation";
import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import { ETUDES_INSURANCE_PRODUCT_DATA } from "@/lib/constants/etudes_insurance";
import {
  calculateEtudesQuote,
  getEtudesAgeOptions,
  getEtudesDureePaiementMax,
  getEtudesDureePaiementOptions,
  getEtudesDureeServiceOptions,
} from "@/lib/etudes/calculate-etudes-quote";
import type {
  EtudesQuoteFormInput,
  EtudesQuoteResult,
} from "@/types/etudes-insurance";

interface EtudesQuoteFormStepProps {
  initialForm?: EtudesQuoteFormInput | null;
  /** Why the answers found in the URL were refused, if they were */
  errorMessage?: string | null;
  onSubmit: (form: EtudesQuoteFormInput, quote: EtudesQuoteResult) => void;
  submitLabel?: string;
  isSubmitting?: boolean;
}

export function EtudesQuoteFormStep({
  initialForm,
  errorMessage,
  onSubmit,
  submitLabel = "Obtenir un devis",
  isSubmitting = false,
}: EtudesQuoteFormStepProps) {
  const ageOptions = useMemo(() => getEtudesAgeOptions(), []);
  const dureeServiceOptions = useMemo(() => getEtudesDureeServiceOptions(), []);

  const [age, setAge] = useState(
    initialForm?.age != null ? String(initialForm.age) : "",
  );
  const [dureePaiement, setDureePaiement] = useState(
    initialForm?.duree_paiement != null
      ? String(initialForm.duree_paiement)
      : "",
  );
  const [dureeService, setDureeService] = useState(
    initialForm?.duree_service != null
      ? String(initialForm.duree_service)
      : "",
  );

  const dureePaiementOptions = useMemo(
    () => (age !== "" ? getEtudesDureePaiementOptions(Number(age)) : []),
    [age],
  );

  const formInput = useMemo((): EtudesQuoteFormInput | null => {
    if (age === "" || dureePaiement === "" || dureeService === "") return null;
    return {
      age: Number(age),
      duree_paiement: Number(dureePaiement),
      duree_service: Number(dureeService),
    };
  }, [age, dureePaiement, dureeService]);

  const quoteResult = useMemo(() => {
    const result = formInput ? calculateEtudesQuote(formInput) : null;
    return result?.ok ? result.quote : null;
  }, [formInput]);

  const canSubmit = quoteResult != null && formInput != null;

  const handleSubmit = () => {
    if (!quoteResult || !formInput) return;
    onSubmit(formInput, quoteResult);
  };

  return (
    <div className="space-y-6">
      <QuoteFormSection title="Cotation Afrikids Etudes" icon={GraduationCap}>
        <p className="text-sm text-text-main text-opacity-80">
          Le produit Afrikids Etudes garantit le versement d&apos;une rente
          annuelle pour les frais de scolarité en cas de Décès ou Invalidité
          Absolue et Définitive (IAD) d&apos;un parent ou tuteur.
        </p>
        {errorMessage ? (
          <p role="alert" className="text-sm text-error-500">
            {errorMessage}
          </p>
        ) : null}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="etudes-age">Âge du souscripteur</Label>
            <Select
              id="etudes-age"
              value={age}
              onChange={(value) => {
                setAge(value);
                setDureePaiement("");
              }}
              options={ageOptions}
              placeholder="Choisir l'âge"
            />
          </div>

          <div>
            <Label htmlFor="etudes-duree-paiement">
              Durée de paiement des cotisations
            </Label>
            <Select
              id="etudes-duree-paiement"
              value={dureePaiement}
              onChange={setDureePaiement}
              options={dureePaiementOptions}
              placeholder="Choisir la durée"
              disabled={age === ""}
            />
            <p className="mt-1.5 text-xs text-gray-500">
              {age === ""
                ? "Choisissez d'abord l'âge."
                : `Maximum ${getEtudesDureePaiementMax(Number(age))} ans à cet âge.`}
            </p>
          </div>

          <div>
            <Label htmlFor="etudes-duree-service">
              Durée de service de la rente
            </Label>
            <Select
              id="etudes-duree-service"
              value={dureeService}
              onChange={setDureeService}
              options={dureeServiceOptions}
              placeholder="Choisir la durée"
            />
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-4 text-sm">
          <div>
            <EtudesQuoteRecapRow
              label="Rente annuelle"
              value={formatAutoAmount(
                ETUDES_INSURANCE_PRODUCT_DATA.rente_annuelle,
                ETUDES_INSURANCE_PRODUCT_DATA.document_info.devise,
              )}
            />
          </div>
          <p className="mt-1.5 text-xs text-gray-500">
            Montant fixe pour ce produit.
          </p>
        </div>
      </QuoteFormSection>

      <QuoteStepNavigation
        showPrevious={false}
        onNext={handleSubmit}
        nextLabel={submitLabel}
        isSubmitting={isSubmitting}
        nextDisabled={!canSubmit}
      />
    </div>
  );
}
