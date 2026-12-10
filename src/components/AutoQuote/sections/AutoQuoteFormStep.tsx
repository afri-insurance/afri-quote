"use client";

import { useMemo, useState } from "react";
import { CarIcon } from "lucide-react";

import Input from "@/components/form/input/InputField";
import Label from "@/components/form/Label";
import Select from "@/components/form/Select";
import { QuoteFormSection } from "@/components/Quote/layout/QuoteFormSection";
import { QuoteStepNavigation } from "@/components/Quote/layout/QuoteStepNavigation";
import {
  calculateAutoQuote,
  getAutoCategoryOptions,
  getAutoCylindreeOptions,
  getAutoDurationOptions,
  getAutoFuelTypeOptions,
  getAutoMotoOptions,
  getAutoPowerOptions,
  getAutoZoneOptions,
  isAutoCylindreeCategory,
  isAutoMotoCategory,
} from "@/lib/auto/calculate-auto-quote";
import type {
  AutoFuelType,
  AutoQuoteFormInput,
  AutoQuoteResult,
} from "@/types/auto-insurance";

interface AutoQuoteFormStepProps {
  initialForm?: AutoQuoteFormInput | null;
  onSubmit: (form: AutoQuoteFormInput, quote: AutoQuoteResult) => void;
}

export function AutoQuoteFormStep({ initialForm, onSubmit }: AutoQuoteFormStepProps) {
  const zoneOptions = useMemo(() => getAutoZoneOptions(), []);

  const [zoneNom, setZoneNom] = useState(initialForm?.zoneNom ?? "");
  const [categoryId, setCategoryId] = useState(initialForm?.categoryId ?? "");
  const [durationLabel, setDurationLabel] = useState(initialForm?.durationLabel ?? "");
  const [fuelType, setFuelType] = useState<"" | AutoFuelType>(initialForm?.fuelType ?? "");
  const [powerCvInput, setPowerCvInput] = useState<string>(
    initialForm?.powerCv ? String(initialForm.powerCv) : "",
  );
  const [motoCharacteristic, setMotoCharacteristic] = useState(
    initialForm?.motoCharacteristic ?? "",
  );

  const hasExplicitZone =
    zoneNom !== "" && zoneOptions.some((option) => option.value === zoneNom);

  const categoryOptions = useMemo(
    () => (hasExplicitZone ? getAutoCategoryOptions(zoneNom) : []),
    [hasExplicitZone, zoneNom],
  );
  const hasExplicitCategory =
    categoryId !== "" &&
    categoryOptions.some((option) => option.value === categoryId);

  const isMoto = useMemo(
    () =>
      hasExplicitZone && hasExplicitCategory
        ? isAutoMotoCategory(zoneNom, categoryId)
        : false,
    [hasExplicitZone, hasExplicitCategory, zoneNom, categoryId],
  );

  const isCylindree = useMemo(
    () =>
      hasExplicitZone && hasExplicitCategory
        ? isAutoCylindreeCategory(zoneNom, categoryId)
        : false,
    [hasExplicitZone, hasExplicitCategory, zoneNom, categoryId],
  );

  const durationOptions = useMemo(
    () =>
      hasExplicitZone && hasExplicitCategory && !isMoto
        ? getAutoDurationOptions(zoneNom, categoryId)
        : [],
    [hasExplicitZone, hasExplicitCategory, isMoto, zoneNom, categoryId],
  );
  const hasExplicitDuration =
    durationLabel !== "" &&
    durationOptions.some((option) => option.value === durationLabel);

  const fuelOptions = useMemo(
    () =>
      hasExplicitZone &&
      hasExplicitCategory &&
      hasExplicitDuration &&
      !isCylindree
        ? getAutoFuelTypeOptions(zoneNom, categoryId, durationLabel)
        : [],
    [
      hasExplicitZone,
      hasExplicitCategory,
      hasExplicitDuration,
      isCylindree,
      zoneNom,
      categoryId,
      durationLabel,
    ],
  );
  const hasExplicitFuel =
    fuelType !== "" && fuelOptions.some((option) => option.value === fuelType);

  const powerOptions = useMemo(
    () =>
      hasExplicitZone &&
      hasExplicitCategory &&
      hasExplicitDuration &&
      hasExplicitFuel &&
      !isCylindree
        ? getAutoPowerOptions(zoneNom, categoryId, durationLabel, fuelType)
        : [],
    [
      hasExplicitZone,
      hasExplicitCategory,
      hasExplicitDuration,
      hasExplicitFuel,
      isCylindree,
      zoneNom,
      categoryId,
      durationLabel,
      fuelType,
    ],
  );

  const cylindreeOptions = useMemo(
    () =>
      hasExplicitZone && hasExplicitCategory && hasExplicitDuration && isCylindree
        ? getAutoCylindreeOptions(zoneNom, categoryId, durationLabel)
        : [],
    [
      hasExplicitZone,
      hasExplicitCategory,
      hasExplicitDuration,
      isCylindree,
      zoneNom,
      categoryId,
      durationLabel,
    ],
  );

  const motoOptions = useMemo(
    () =>
      hasExplicitZone && hasExplicitCategory && isMoto
        ? getAutoMotoOptions(zoneNom, categoryId)
        : [],
    [hasExplicitZone, hasExplicitCategory, isMoto, zoneNom, categoryId],
  );
  const hasExplicitMoto =
    motoCharacteristic !== "" &&
    (isCylindree
      ? cylindreeOptions.some((option) => option.value === motoCharacteristic)
      : motoOptions.some((option) => option.value === motoCharacteristic));

  const parsedPowerCv = useMemo(() => {
    const val = parseInt(powerCvInput, 10);
    return isNaN(val) || val <= 0 ? 0 : val;
  }, [powerCvInput]);

  const powerLabel = useMemo(() => {
    if (parsedPowerCv === 0 || powerOptions.length === 0) return "";

    const matchedOption = powerOptions.find((opt) => {
      const match = opt.label.match(/\d+/g);
      if (!match) return false;

      if (opt.label.includes("Jusqu'à") || opt.label.includes("jusqu'à")) {
        return parsedPowerCv <= parseInt(match[0], 10);
      }
      if (opt.label.includes("ET +") || opt.label.includes("et +")) {
        return parsedPowerCv >= parseInt(match[0], 10);
      }
      if (match.length >= 2) {
        const min = parseInt(match[0], 10);
        const max = parseInt(match[1], 10);
        return parsedPowerCv >= min && parsedPowerCv <= max;
      }
      return false;
    });

    return matchedOption ? matchedOption.value : "";
  }, [parsedPowerCv, powerOptions]);

  const hasValidPower = parsedPowerCv > 0 && powerLabel !== "";

  const quoteResult = useMemo(() => {
    if (!hasExplicitZone || !hasExplicitCategory) return null;

    if (isMoto) {
      if (!hasExplicitMoto) return null;
      return calculateAutoQuote({
        zoneNom,
        categoryId,
        durationLabel: "",
        fuelType: "essence",
        powerLabel: "",
        powerCv: 0,
        motoCharacteristic,
      });
    }

    if (isCylindree) {
      if (!hasExplicitDuration || !hasExplicitMoto) return null;
      return calculateAutoQuote({
        zoneNom,
        categoryId,
        durationLabel,
        powerLabel: motoCharacteristic,
        powerCv: 0,
        motoCharacteristic,
      });
    }

    if (!hasExplicitDuration || !hasExplicitFuel || !hasValidPower) return null;

    return calculateAutoQuote({
      zoneNom,
      categoryId,
      durationLabel,
      fuelType,
      powerLabel,
      powerCv: parsedPowerCv,
    });
  }, [
    hasExplicitZone,
    hasExplicitCategory,
    hasExplicitDuration,
    hasExplicitFuel,
    hasValidPower,
    hasExplicitMoto,
    isMoto,
    isCylindree,
    zoneNom,
    categoryId,
    durationLabel,
    fuelType,
    powerLabel,
    parsedPowerCv,
    motoCharacteristic,
  ]);

  const canSubmit = quoteResult != null;

  const handleZoneChange = (value: string) => {
    setZoneNom(value);
    setCategoryId("");
    setDurationLabel("");
    setFuelType("");
    setPowerCvInput("");
    setMotoCharacteristic("");
  };

  const handleCategoryChange = (value: string) => {
    setCategoryId(value);
    setFuelType("");
    setPowerCvInput("");
    setMotoCharacteristic("");
    const durations = getAutoDurationOptions(zoneNom, value);
    const usesCylindree = isAutoCylindreeCategory(zoneNom, value);
    setDurationLabel(
      usesCylindree && durations.length === 1 ? durations[0].value : "",
    );
  };

  const handleDurationChange = (value: string) => {
    setDurationLabel(value);
    setFuelType("");
    setPowerCvInput("");
    setMotoCharacteristic("");
  };

  const handleFuelChange = (value: string) => {
    setFuelType(value as AutoFuelType);
    setPowerCvInput("");
  };

  const handleSubmit = () => {
    if (!quoteResult) return;
    onSubmit(buildFormInput(), quoteResult);
  };

  function buildFormInput(): AutoQuoteFormInput {
    if (isMoto) {
      return {
        zoneNom,
        categoryId,
        durationLabel: "",
        fuelType: "essence",
        powerLabel: "",
        powerCv: 0,
        motoCharacteristic,
      };
    }
    if (isCylindree) {
      return {
        zoneNom,
        categoryId,
        durationLabel,
        powerLabel: motoCharacteristic,
        powerCv: 0,
        motoCharacteristic,
      };
    }
    return {
      zoneNom,
      categoryId,
      durationLabel,
      fuelType: fuelType as AutoFuelType,
      powerLabel,
      powerCv: parsedPowerCv,
    };
  }

  return (
    <div className="space-y-6">
      <QuoteFormSection title="Cotation automobile" icon={CarIcon}>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="auto-zone">Zone</Label>
            <Select
              id="auto-zone"
              value={hasExplicitZone ? zoneNom : ""}
              onChange={handleZoneChange}
              options={zoneOptions}
              placeholder="Choisir une zone"
            />
          </div>

          <div>
            <Label htmlFor="auto-category">Catégorie</Label>
            <Select
              id="auto-category"
              value={hasExplicitCategory ? categoryId : ""}
              onChange={handleCategoryChange}
              options={categoryOptions}
              placeholder="Choisir une catégorie"
              disabled={!hasExplicitZone || categoryOptions.length === 0}
            />
          </div>

          {isMoto ? (
            <div className="sm:col-span-2">
              <Label htmlFor="auto-moto">Caractéristique</Label>
              <Select
                id="auto-moto"
                value={hasExplicitMoto ? motoCharacteristic : ""}
                onChange={setMotoCharacteristic}
                options={motoOptions}
                placeholder="Choisir une caractéristique"
                disabled={motoOptions.length === 0}
              />
            </div>
          ) : (
            <>
              <div>
                <Label htmlFor="auto-duration">Durée</Label>
                <Select
                  id="auto-duration"
                  value={hasExplicitDuration ? durationLabel : ""}
                  onChange={handleDurationChange}
                  options={durationOptions}
                  placeholder="Choisir une durée"
                  disabled={!hasExplicitCategory || durationOptions.length === 0}
                />
              </div>

              {isCylindree ? (
                <div>
                  <Label htmlFor="auto-cylindree">Cylindrée</Label>
                  <Select
                    id="auto-cylindree"
                    value={hasExplicitMoto ? motoCharacteristic : ""}
                    onChange={setMotoCharacteristic}
                    options={cylindreeOptions}
                    placeholder="Choisir la cylindrée"
                    disabled={!hasExplicitDuration || cylindreeOptions.length === 0}
                  />
                </div>
              ) : (
                <>
                  <div>
                    <Label htmlFor="auto-fuel">Énergie (Diesel ou Essence)</Label>
                    <Select
                      id="auto-fuel"
                      value={hasExplicitFuel ? fuelType : ""}
                      onChange={handleFuelChange}
                      options={fuelOptions}
                      placeholder="Choisir le type"
                      disabled={!hasExplicitDuration || fuelOptions.length === 0}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <Label htmlFor="auto-power">Puissance (CV)</Label>
                    <Input
                      id="auto-power"
                      type="number"
                      min={1}
                      max={99}
                      value={powerCvInput}
                      onChange={(e) => setPowerCvInput(e.target.value)}
                      placeholder="Ex: 2"
                      disabled={!hasExplicitFuel}
                    />
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </QuoteFormSection>

      <QuoteStepNavigation
        showPrevious={false}
        onNext={handleSubmit}
        nextLabel="Obtenir un devis"
        nextDisabled={!canSubmit}
      />
    </div>
  );
}
