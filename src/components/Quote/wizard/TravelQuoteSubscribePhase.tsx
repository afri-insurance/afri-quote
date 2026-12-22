"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

import { QuoteStepNavigation } from "@/components/Quote/layout/QuoteStepNavigation";
import { SubscribePaymentStep } from "@/components/Policy/SubscribePaymentStep";
import { SubscribePersonFields } from "@/components/Policy/SubscribePersonFields";
import { SubscribeRecapStep } from "@/components/Policy/SubscribeRecapStep";
import { useStartTravelPayment, useTravelPaymentProgress } from "@/hooks/use-travel-payment";
import { getPaymentInitiatedMessage } from "@/lib/errorCode";
import {
  isValidCameroonPhone,
  normalizeCameroonPhone,
  validateCameroonPhoneInput,
} from "@/lib/smobilpay/phone";
import { roundPaymentAmountUp } from "@/lib/smobilpay/payment-amount";
import { TRAVEL_QUOTE_FLOW_STEP } from "@/lib/constants/quote-flow";
import {
  languageCodeFromQuoteContext,
  subscriptionCountryFromQuoteContext,
} from "@/lib/travel/quote-subscribe-context";
import {
  readQuoteHolderFromStorage,
  writeQuoteHolderToStorage,
} from "@/lib/travel/quote-holder-storage";
import {
  readQuoteRecapFromStorage,
  writeQuoteRecapToStorage,
} from "@/lib/travel/quote-recap-storage";
import type { ParsedSelectedPlan } from "@/lib/travel/quote-wizard-url";
import {
  ageFromBirthDate,
  hasOldestAgeInRange,
  stripDiacritics,
} from "@/lib/utils";
import { usePlanStore } from "@/store/planStore";
import {
  HOLDER_FIELDS,
  type PersonFormData,
  type Step,
  type SubscriberFormData,
} from "@/types/subscribe";
import type {
  SubscribePolicyInputDto,
  TravelerInfoData,
  TripDetailsData,
} from "@/types/travel";

function getSubscriberPhonesError(data: SubscriberFormData): string | null {
  const holder = validateCameroonPhoneInput(data.phone_number);
  if (holder !== true) {
    return "Le téléphone du souscripteur est invalide. Corrigez-le à l'étape « Vos détails ».";
  }
  for (let i = 0; i < data.groupMembers.length; i++) {
    const memberErr = validateCameroonPhoneInput(data.groupMembers[i].phone_number);
    if (memberErr !== true) {
      return `Le téléphone du membre ${i + 2} est invalide. Corrigez-le à l'étape « Vos détails ».`;
    }
  }
  return null;
}

function normalizeSubscriberPhones(data: SubscriberFormData): SubscriberFormData {
  return {
    ...data,
    phone_number: normalizeCameroonPhone(data.phone_number),
    groupMembers: data.groupMembers.map((member) => ({
      ...member,
      phone_number: normalizeCameroonPhone(member.phone_number),
    })),
  };
}

interface TravelQuoteSubscribePhaseProps {
  flowStep: typeof TRAVEL_QUOTE_FLOW_STEP.DETAILS | typeof TRAVEL_QUOTE_FLOW_STEP.RECAP | typeof TRAVEL_QUOTE_FLOW_STEP.PAYMENT;
  tripDetails: TripDetailsData;
  travelerInfo: TravelerInfoData;
  selection: ParsedSelectedPlan;
  onBack: () => void;
  onGoToRecap: () => void;
  onGoToPayment: () => void;
}

export function TravelQuoteSubscribePhase({
  flowStep,
  tripDetails,
  travelerInfo,
  selection,
  onBack,
  onGoToRecap,
  onGoToPayment,
}: TravelQuoteSubscribePhaseProps) {
  const router = useRouter();
  const startPayment = useStartTravelPayment();

  const [recapData, setRecapData] = useState<SubscriberFormData | null>(null);
  const [walletPhone, setWalletPhone] = useState("");
  const [payChannel, setPayChannel] = useState<"" | "om" | "momo">("");
  const [startError, setStartError] = useState<string | null>(null);
  const [detailsSubStep, setDetailsSubStep] = useState<Step>(1);

  const { plan, quoteCode, quoteContext } = selection;
  const { progress, isFirstCheck, refetch: checkPayment } = useTravelPaymentProgress(
    plan.product_index,
    flowStep === TRAVEL_QUOTE_FLOW_STEP.PAYMENT,
  );
  const finishedPolicyId = progress?.state === "DONE" ? progress.policyId : null;

  // The contract exists: show it. The email leaves from the server.
  useEffect(() => {
    if (!finishedPolicyId) return;
    toast.success("Souscription effectuée avec succès.");
    router.push(`/quote/${finishedPolicyId}`);
  }, [finishedPolicyId, router]);

  const expectedOldestAge = travelerInfo.oldest_traveler_age;
  const additionalTravelerCount =
    tripDetails.adult > 1 ? tripDetails.adult - 1 : 0;
  const hasGroup = additionalTravelerCount > 0;

  // Retrouve la tranche d'âge couverte (min_age / max_age) qui correspond
  // à l'âge déclaré lors de l'étape devis, pour la catégorie et destination choisies.
  const matchedRange = usePlanStore((s) => {
    const destination = s.plans
      .find((c) => c.name === tripDetails.product_category)
      ?.destinations.find((d) => d.destination === tripDetails.destination_area);
    if (!destination) return null;
    return (
      destination.age_ranges.find(
        (r) => expectedOldestAge >= r.min_age && expectedOldestAge < r.max_age,
      ) ??
      destination.age_ranges.find((r) => expectedOldestAge === r.max_age) ??
      null
    );
  });

  const destination = tripDetails.destination_area;

  const isSubmitting = startPayment.isPending;

  const emptyMember = useCallback(
    (): PersonFormData => ({
      title: "M",
      first_name: "",
      last_name: "",
      birth_date: "",
      email: "",
      phone_number: "",
      address: "",
      city: "",
      passport_number: "",
      passeport_exp_date: "",
      destination_country: tripDetails.destination_country,
      residence_country: "",
      nationality: "",
    }),
    [tripDetails.destination_country],
  );

  const {
    control,
    register,
    handleSubmit,
    reset,
    getValues,
    trigger,
    watch,
    formState: { errors },
  } = useForm<SubscriberFormData>({
    mode: "onSubmit",
    defaultValues: {
      ...emptyMember(),
      groupMembers: Array.from({ length: additionalTravelerCount }, emptyMember),
    },
  });

  useEffect(() => {
    const stored = readQuoteHolderFromStorage();
    if (stored) {
      reset({
        ...emptyMember(),
        ...stored,
        groupMembers: Array.from({ length: additionalTravelerCount }, emptyMember),
      });
    }
  }, [additionalTravelerCount, emptyMember, reset]);

  useEffect(() => {
    if (
      flowStep === TRAVEL_QUOTE_FLOW_STEP.RECAP ||
      flowStep === TRAVEL_QUOTE_FLOW_STEP.PAYMENT
    ) {
      setRecapData(readQuoteRecapFromStorage());
    }
  }, [flowStep]);

  useEffect(() => {
    if (flowStep !== TRAVEL_QUOTE_FLOW_STEP.PAYMENT || !recapData) return;
    const phoneError = getSubscriberPhonesError(recapData);
    if (!phoneError) return;
    toast.error(phoneError);
    onBack();
  }, [flowStep, recapData, onBack]);

  const [holderBirthDate, groupMembers] = watch(["birth_date", "groupMembers"]) as [
    string,
    PersonFormData[],
  ];

  const detectedOldestAge = useMemo(() => {
    const ages = [
      ageFromBirthDate(holderBirthDate),
      ...(groupMembers ?? []).map((m) => ageFromBirthDate(m.birth_date)),
    ].filter((v): v is number => v != null);
    return ages.length ? Math.max(...ages) : null;
  }, [holderBirthDate, groupMembers]);

  const ageState: "neutral" | "match" | "mismatch" = useMemo(() => {
    if (!matchedRange) return "neutral";
    if (detectedOldestAge == null) return "neutral";
    return detectedOldestAge >= matchedRange.min_age && detectedOldestAge <= matchedRange.max_age
      ? "match"
      : "mismatch";
  }, [detectedOldestAge, matchedRange]);

  const ageInfoMessage = useMemo(() => {
    if (!matchedRange) return null;
    const { min_age, max_age } = matchedRange;
    if (detectedOldestAge == null) {
      return `Tranche d'âge attendue : ${min_age} – ${max_age} ans.`;
    }
    if (detectedOldestAge >= min_age && detectedOldestAge <= max_age) {
      return `Vérification OK : le plus âgé a ${detectedOldestAge} ans (tranche couverte : ${min_age} – ${max_age} ans).`;
    }
    return `Attention : le plus âgé a ${detectedOldestAge} ans, mais la tranche couverte est ${min_age} – ${max_age} ans.`;
  }, [detectedOldestAge, matchedRange]);

  const ageBannerClasses =
    ageState === "match"
      ? "border-emerald-300 bg-emerald-50 text-emerald-700"
      : ageState === "mismatch"
        ? "border-amber-300 bg-amber-50 text-amber-800"
        : "border-border bg-card text-text-main";

  const onNextDetailsSubStep = async () => {
    const ok = await trigger(HOLDER_FIELDS);
    if (ok) setDetailsSubStep(2);
  };

  const hasValidOldestAge = (data: SubscriberFormData) => {
    if (!matchedRange) return true; // Pas de tranche connue : on laisse passer
    if (!hasOldestAgeInRange(data, matchedRange.min_age, matchedRange.max_age)) {
      toast.error(
        `L'âge du plus âgé doit être compris entre ${matchedRange.min_age} et ${matchedRange.max_age} ans. Veuillez corriger les dates de naissance avant de continuer.`,
      );
      return false;
    }
    return true;
  };

  const onDetailsSubmit = (data: SubscriberFormData) => {
    if (!hasValidOldestAge(data)) return;
    const normalized = normalizeSubscriberPhones(data);
    writeQuoteHolderToStorage({
      title: normalized.title,
      first_name: normalized.first_name,
      last_name: normalized.last_name,
      birth_date: normalized.birth_date,
      email: normalized.email,
      phone_number: normalized.phone_number,
      address: normalized.address,
      city: normalized.city,
      passport_number: normalized.passport_number,
      passeport_exp_date: normalized.passeport_exp_date,
      destination_country: normalized.destination_country,
      residence_country: normalized.residence_country,
      nationality: normalized.nationality,
    });
    writeQuoteRecapToStorage(normalized);
    setRecapData(normalized);
    onGoToRecap();
  };

  const handleContinueToPayment = () => {
    if (!recapData) return;
    const phoneError = getSubscriberPhonesError(recapData);
    if (phoneError) {
      toast.error(phoneError);
      return;
    }
    onGoToPayment();
  };

  /** What the insurer needs. Our server sends it once the payment is checked. */
  const buildSubscriptionRequest = (data: SubscriberFormData): SubscribePolicyInputDto => {
    const sanitizeCountry = (value: string) => stripDiacritics(value);

    return {
      subscription_country: sanitizeCountry(
        subscriptionCountryFromQuoteContext(quoteContext),
      ),
      language_code: languageCodeFromQuoteContext(quoteContext),
      agent_scope: "",
      quote_code: quoteCode.trim() || undefined,
      policy_holder: [
        {
          title: data.title,
          first_name: data.first_name,
          last_name: data.last_name,
          birth_date: data.birth_date,
          email: data.email,
          address: data.address,
          is_policy_beneficiary: 0,
        },
      ],
      beneficiaries: [
        {
          title: data.title,
          first_name: data.first_name,
          last_name: data.last_name,
          email: data.email,
          passport_number: data.passport_number,
          phone_number: data.phone_number,
          birth_date: data.birth_date,
          address: data.address,
          passeport_exp_date: data.passeport_exp_date,
          city: data.city,
          destination_country: sanitizeCountry(data.destination_country),
          residence_country: sanitizeCountry(data.residence_country),
          nationality: sanitizeCountry(data.nationality),
        },
        ...data.groupMembers.map((m) => ({
          title: m.title,
          first_name: m.first_name,
          last_name: m.last_name,
          email: m.email,
          passport_number: m.passport_number,
          phone_number: m.phone_number,
          birth_date: m.birth_date,
          address: m.address,
          passeport_exp_date: m.passeport_exp_date,
          city: m.city,
          destination_country: sanitizeCountry(m.destination_country),
          residence_country: sanitizeCountry(m.residence_country),
          nationality: sanitizeCountry(m.nationality),
        })),
      ],
      consents: [],
      payment: { type: "MANAGED_BY_PARTNER" },
      addons: [],
    };
  };

  const canInitierPaiement =
    isValidCameroonPhone(normalizeCameroonPhone(walletPhone)) &&
    (payChannel === "om" || payChannel === "momo");

  /** The customer can pay when there is no order, or after a failed payment. */
  const canStartPayment =
    canInitierPaiement &&
    !startPayment.isPending &&
    !isFirstCheck &&
    (progress == null || progress.state === "FAILED");

  const handleInitierPaiement = () => {
    if (!recapData || !canStartPayment) return;
    // Checked before the payment: a customer must never pay and be refused later.
    if (!hasValidOldestAge(recapData)) return;

    setStartError(null);
    startPayment.mutate(
      {
        productIndex: plan.product_index,
        displayedAmount: roundPaymentAmountUp(plan.price),
        channel: payChannel,
        paymentPhone: normalizeCameroonPhone(walletPhone),
        destination,
        subscriptionRequest: buildSubscriptionRequest(recapData),
      },
      {
        onSuccess: (res) => {
          if (!res.ok) {
            setStartError(res.error?.message ?? "Impossible d'initier le paiement.");
          }
        },
        onError: () => {
          setStartError(
            "La connexion a été interrompue. Vérifiez votre téléphone avant de réessayer.",
          );
        },
        // Even after an error, an order may exist: ask the server.
        onSettled: () => void checkPayment(),
      },
    );
  };

  if (flowStep === TRAVEL_QUOTE_FLOW_STEP.DETAILS) {
    const showHolder = detailsSubStep === 1;
    const showGroup = hasGroup && detailsSubStep === 2;

    const detailsFormId = "travel-quote-details-form";

    const handleDetailsPrevious = () => {
      if (hasGroup && detailsSubStep === 2) {
        setDetailsSubStep(1);
        return;
      }
      onBack();
    };

    return (
      <div className="space-y-4">
        {ageInfoMessage && (
          <div className={`rounded-lg border p-3 text-sm ${ageBannerClasses}`}>
            {ageInfoMessage}
          </div>
        )}

        <form
          id={detailsFormId}
          onSubmit={handleSubmit(onDetailsSubmit)}
          noValidate
          className="space-y-4"
        >
          <div className="rounded-lg border border-gray-200 bg-white p-4 sm:p-6">
            <h2 className="mb-6 text-2xl font-bold">Vos détails</h2>

            {showHolder && (
              <SubscribePersonFields
                control={control}
                register={register}
                getValues={getValues}
                errors={errors}
                namePrefix=""
                title="Informations du souscripteur"
              />
            )}

            {showGroup && (
              <div className="space-y-4">
                {Array.from({ length: additionalTravelerCount }).map((_, index) => (
                  <SubscribePersonFields
                    key={`member-${index}`}
                    control={control}
                    register={register}
                    getValues={getValues}
                    errors={errors}
                    namePrefix={`groupMembers.${index}.`}
                    title={`Informations du membre ${index + 2}`}
                  />
                ))}
              </div>
            )}
          </div>

          {hasGroup && detailsSubStep === 1 ? (
            <QuoteStepNavigation
              onPrevious={handleDetailsPrevious}
              onNext={() => void onNextDetailsSubStep()}
            />
          ) : (
            <QuoteStepNavigation
              onPrevious={handleDetailsPrevious}
              nextType="submit"
              nextFormId={detailsFormId}
              isSubmitting={isSubmitting}
            />
          )}
        </form>
      </div>
    );
  }

  if (flowStep === TRAVEL_QUOTE_FLOW_STEP.RECAP && recapData) {
    return (
      <SubscribeRecapStep
        recapData={recapData}
        isSubmitting={isSubmitting}
        onBack={onBack}
        onContinue={handleContinueToPayment}
      />
    );
  }

  if (flowStep === TRAVEL_QUOTE_FLOW_STEP.PAYMENT && recapData) {
    return (
      <SubscribePaymentStep
        progress={progress}
        startError={startError}
        startedMessage={getPaymentInitiatedMessage(payChannel)}
        walletPhone={walletPhone}
        payChannel={payChannel}
        canStartPayment={canStartPayment}
        startPending={startPayment.isPending}
        onWalletPhoneChange={(value) =>
          setWalletPhone(normalizeCameroonPhone(value))
        }
        onPayChannelChange={setPayChannel}
        onBack={onBack}
        onStartPayment={handleInitierPaiement}
      />
    );
  }

  return null;
}
