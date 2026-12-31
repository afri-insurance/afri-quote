"use client";

import { useState, useTransition } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { checkPaymentAction, startPaymentAction } from "@/actions/subscription.actions";
import Input from "@/components/form/input/InputField";
import Button from "@/components/ui/button/Button";
import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import { getPaymentInitiatedMessage } from "@/lib/errorCode";
import { CONTRACT_NOTICE } from "@/lib/subscription/contract-notice";
import {
  failedPaymentMessage,
  type InitialPaymentState,
  mayAlreadyBePaying,
  PAYMENT_CHANNEL_OPTIONS,
  shouldKeepChecking,
  startPaymentErrorMessage,
} from "@/lib/subscription/payment-view";
import type { PaymentChannel } from "@/server/subscription/payment/payment-rules";
import { cleanCameroonMobile } from "@/server/subscription/persons/field-rules";

const CHECK_INTERVAL_MS = 5000;

const PANEL_CLASS =
  "space-y-4 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6";

interface PaymentPanelProps {
  subscriptionId: string;
  /** Shown only: the server charges the amount saved in the database. */
  premiumAmount: number;
  /** What the payment is for, when the product has something to say. */
  paymentNotice?: string;
  initialState: InitialPaymentState;
}

/**
 * Payment form, then follow-up of the payment.
 * The state always comes from the server, which asks Smobilpay:
 * nothing here decides that a payment succeeded.
 */
export function PaymentPanel({
  subscriptionId,
  premiumAmount,
  paymentNotice,
  initialState,
}: PaymentPanelProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isStarting, startTransition] = useTransition();
  const [channel, setChannel] = useState<PaymentChannel | "">("");
  const [phone, setPhone] = useState("");
  const [startError, setStartError] = useState<string | null>(null);
  const [isFollowing, setIsFollowing] = useState(initialState === "PENDING");
  /** Changes at each attempt, so that an old answer is never shown for a new payment. */
  const [attempt, setAttempt] = useState(0);

  const { data: check } = useQuery({
    queryKey: ["subscriptionPayment", subscriptionId, attempt] as const,
    queryFn: () => checkPaymentAction(subscriptionId),
    enabled: isFollowing,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (query) =>
      shouldKeepChecking(query.state.data) ? CHECK_INTERVAL_MS : false,
    // The customer often leaves this tab to confirm the payment.
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: (query) => shouldKeepChecking(query.state.data),
    refetchOnReconnect: (query) => shouldKeepChecking(query.state.data),
  });

  const signInUrl = `/auth/signin?callbackUrl=${encodeURIComponent(pathname)}`;

  const followPayment = () => {
    setAttempt((current) => current + 1);
    setIsFollowing(true);
  };

  const handlePay = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStartError(null);
    startTransition(async () => {
      try {
        const result = await startPaymentAction(subscriptionId, channel, phone);
        if (result.ok || mayAlreadyBePaying(result.error)) {
          followPayment();
          return;
        }
        if (result.error === "NOT_SIGNED_IN") {
          router.push(signInUrl);
          return;
        }
        // The previous attempt is over: only the new error matters.
        setIsFollowing(false);
        setStartError(startPaymentErrorMessage(result.error));
        if (result.error === "NOT_READY") {
          router.refresh();
        }
      } catch {
        // Connection lost: the request may have been sent, so ask the server.
        followPayment();
      }
    });
  };

  if (initialState === "PAID" || (isFollowing && check?.ok && check.state === "PAID")) {
    return (
      <section role="status" className={PANEL_CLASS}>
        <h2 className="text-lg font-bold text-green-800">Paiement confirmé</h2>
        <p className="text-sm">
          Nous avons bien reçu votre paiement de {formatAutoAmount(premiumAmount, "FCFA")}.
          Vous pouvez télécharger votre reçu dès maintenant.
        </p>
        {paymentNotice && <p className="text-sm">{paymentNotice}</p>}
        <p className="text-sm font-semibold">{CONTRACT_NOTICE}</p>
        <a
          href={`/souscription/${encodeURIComponent(subscriptionId)}/recu`}
          className="inline-flex w-full items-center justify-center rounded-lg bg-brand-primary px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-orange-600 sm:w-auto"
        >
          Télécharger mon reçu (PDF)
        </a>
      </section>
    );
  }

  if (isFollowing && check && !check.ok) {
    return (
      <section role="alert" className={PANEL_CLASS}>
        <h2 className="text-lg font-bold text-brand-secondary">Suivi interrompu</h2>
        <p className="text-sm">
          {check.error === "NOT_SIGNED_IN"
            ? "Votre session a expiré. Reconnectez-vous pour suivre votre paiement."
            : "Nous ne retrouvons pas votre souscription. Merci de nous contacter."}
        </p>
        <p className="text-sm font-semibold">Ne payez pas une deuxième fois.</p>
        {check.error === "NOT_SIGNED_IN" && (
          <Link href={signInUrl} className="text-sm font-semibold text-brand-primary underline">
            Me reconnecter
          </Link>
        )}
      </section>
    );
  }

  if (isFollowing && check?.ok && check.state === "REVIEW") {
    return (
      <section role="status" className={PANEL_CLASS}>
        <h2 className="text-lg font-bold text-brand-secondary">Paiement en vérification</h2>
        <p className="text-sm">
          Nous n&apos;avons pas pu confirmer votre paiement automatiquement. Il doit être
          vérifié par notre équipe.
        </p>
        <p className="text-sm font-semibold">Ne payez pas une deuxième fois.</p>
      </section>
    );
  }

  if (isFollowing && shouldKeepChecking(check)) {
    return (
      <section role="status" className={PANEL_CLASS}>
        <h2 className="text-lg font-bold text-brand-secondary">Paiement en cours</h2>
        <p className="text-sm">
          {channel
            ? getPaymentInitiatedMessage(channel)
            : "Validez la demande de paiement sur votre téléphone, si ce n'est pas déjà fait."}
        </p>
        <p className="text-sm">
          Nous vérifions le paiement automatiquement. Gardez cette page ouverte jusqu&apos;à
          la confirmation. Si vous la fermez, revenez-y pour connaître le résultat.
        </p>
        <p className="text-sm font-semibold">Ne payez pas une deuxième fois.</p>
      </section>
    );
  }

  // Not started, or the last payment failed: the customer can pay.
  const message =
    startError ??
    (isFollowing && check?.ok
      ? check.state === "FAILED"
        ? failedPaymentMessage(check.errorCode)
        : "Aucun paiement n'est en cours. Vous pouvez réessayer."
      : null);
  const canPay = channel !== "" && cleanCameroonMobile(phone) !== null && !isStarting;

  return (
    <form onSubmit={handlePay} noValidate className={PANEL_CLASS}>
      {paymentNotice && <p className="text-sm">{paymentNotice}</p>}
      <fieldset disabled={isStarting} className="space-y-2">
        <legend className="mb-2 text-sm font-semibold">Moyen de paiement</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {PAYMENT_CHANNEL_OPTIONS.map((option) => (
            <label
              key={option.value}
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-gray-300 p-4 text-sm font-medium has-checked:border-brand-primary has-checked:ring-1 has-checked:ring-brand-primary"
            >
              <input
                type="radio"
                name="payment-channel"
                value={option.value}
                checked={channel === option.value}
                onChange={() => setChannel(option.value)}
                className="h-4 w-4 accent-brand-primary"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="space-y-2">
        <label htmlFor="payment-phone" className="block text-sm font-semibold">
          Numéro à débiter
        </label>
        <Input
          id="payment-phone"
          name="payment-phone"
          type="tel"
          autoComplete="tel"
          placeholder="6 90 12 34 56"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          disabled={isStarting}
          hint="Le numéro du compte Orange Money ou MTN qui paie."
        />
      </div>

      {message && (
        <p role="alert" className="text-sm text-red-600">
          {message}
        </p>
      )}

      <Button
        type="submit"
        disabled={!canPay}
        className="w-full rounded-lg px-6 py-3 font-semibold sm:w-auto"
      >
        {isStarting
          ? "Envoi de la demande…"
          : `Payer ${formatAutoAmount(premiumAmount, "FCFA")}`}
      </Button>
    </form>
  );
}
