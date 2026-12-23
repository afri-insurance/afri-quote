"use client";

import InputField from "@/components/form/input/InputField";
import Label from "@/components/form/Label";
import Select from "@/components/form/Select";
import { QuoteStepNavigation } from "@/components/Quote/layout/QuoteStepNavigation";
import { TravelPaymentStatus } from "@/components/Policy/TravelPaymentStatus";
import type { TravelPaymentProgress } from "@/types/travel-payment";

interface PaymentStepProps {
  /** The customer's order, or null if there is none yet. */
  progress: TravelPaymentProgress | null;
  startError: string | null;
  startedMessage: string;
  walletPhone: string;
  payChannel: "" | "om" | "momo";
  canStartPayment: boolean;
  startPending: boolean;
  onWalletPhoneChange: (value: string) => void;
  onPayChannelChange: (value: "" | "om" | "momo") => void;
  onBack: () => void;
  onStartPayment: () => void;
}

export type { PaymentStepProps };

export function SubscribePaymentStep({
  progress,
  startError,
  startedMessage,
  walletPhone,
  payChannel,
  canStartPayment,
  startPending,
  onWalletPhoneChange,
  onPayChannelChange,
  onBack,
  onStartPayment,
}: PaymentStepProps) {
  /** The form is locked while an order is being paid or checked. */
  const paymentFormLocked =
    startPending || (progress != null && progress.state !== "FAILED");

  return (
    <div className="space-y-4">
      <div className="space-y-4 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-xl font-bold text-brand-secondary">Paiement mobile</h2>
        <p className="text-sm text-text-main text-opacity-90">
          Renseignez le numéro du compte à débiter et le réseau.
        </p>

        <div className="space-y-4">
          <div>
            <Label className="mb-2 font-semibold text-text-main">
              Numéro de téléphone (paiement) <span className="text-red-500">*</span>
            </Label>
            <InputField
              type="tel"
              placeholder="2376XXXXXXXX"
              value={walletPhone}
              onChange={(e) => onWalletPhoneChange(e.target.value)}
              disabled={paymentFormLocked}
              className="border bg-white dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
          <div>
            <Label className="mb-2 font-semibold text-text-main">
              Moyen de paiement <span className="text-red-500">*</span>
            </Label>
            <Select
              id="pay-channel"
              name="payChannel"
              value={payChannel}
              disabled={paymentFormLocked}
              onChange={(v: string) => onPayChannelChange(v as "" | "om" | "momo")}
              options={[
                { value: "", label: "Choisir…" },
                { value: "momo", label: "Mobile Money (MTN)" },
                { value: "om", label: "Orange Money" },
              ]}
              className="border bg-white py-3 dark:border-zinc-600 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        </div>

        <TravelPaymentStatus
          progress={progress}
          startError={startError}
          startedMessage={startedMessage}
        />
      </div>

      <QuoteStepNavigation
        onPrevious={onBack}
        onNext={onStartPayment}
        nextLabel="Initier le paiement"
        showNext={true}
        nextDisabled={!canStartPayment}
        previousDisabled={paymentFormLocked}
        isSubmitting={startPending}
      />
    </div>
  );
}
