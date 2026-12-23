"use client";

import type { TravelPaymentProgress } from "@/types/travel-payment";

interface TravelPaymentStatusProps {
  progress: TravelPaymentProgress | null;
  /** Error of the last attempt to start a payment. */
  startError: string | null;
  /** How to confirm the payment on the phone. */
  startedMessage: string;
}

/** Tells the customer where the payment is, and never to pay twice. */
export function TravelPaymentStatus({
  progress,
  startError,
  startedMessage,
}: TravelPaymentStatusProps) {
  if (progress == null || progress.state === "FAILED") {
    const message =
      startError ??
      (progress ? `${progress.message} Vous pouvez relancer le paiement.` : null);
    return message ? (
      <p role="alert" className="text-sm text-red-600">
        {message}
      </p>
    ) : null;
  }

  return (
    <div
      role="status"
      className="space-y-2 rounded-lg border border-border bg-muted/30 p-4 text-sm text-text-main"
    >
      {progress.state === "WAITING_PAYMENT" && progress.problem && (
        <>
          <p role="alert" className="font-semibold text-red-600">
            {progress.problem}
          </p>
          <p>
            Nous attendons la confirmation de l&apos;opérateur. Dès que l&apos;échec est
            confirmé, vous pourrez relancer le paiement.
          </p>
        </>
      )}
      {progress.state === "WAITING_PAYMENT" && !progress.problem && (
        <>
          <p>{startedMessage}</p>
          <p>
            Nous vérifions le paiement automatiquement. Si vous avez validé, vous
            pouvez fermer cette page : le contrat vous sera envoyé par email.
          </p>
        </>
      )}
      {progress.state === "CREATING_CONTRACT" && (
        <p>Paiement reçu. Votre contrat est en cours de création…</p>
      )}
      {progress.state === "REVIEW" && (
        <p>
          Votre commande est en cours de vérification par notre équipe, qui vous
          contactera.
        </p>
      )}
      {progress.state === "DONE" && (
        <p>Votre contrat est prêt. Il vous est aussi envoyé par email.</p>
      )}
      {progress.state !== "DONE" && (
        <p className="font-semibold">Ne payez pas une deuxième fois.</p>
      )}
      <p>
        Numéro de Référence du paiement :{" "}
        <span className="font-mono">{progress.orderId}</span>
      </p>
    </div>
  );
}
