"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FileSignature } from "lucide-react";

import Button from "@/components/ui/button/Button";
import { startSubscriptionAction } from "@/actions/subscription.actions";
import { formatAutoAmount } from "@/lib/auto/format-auto-amount";

interface StartSubscriptionButtonProps {
  productId: string;
  /** What the customer selected. The server re-checks it and computes the price. */
  selection: Record<string, string | boolean>;
}

/** Messages shown to the customer, by error code. */
const ERROR_MESSAGES: Record<string, string> = {
  PRODUCT_UNAVAILABLE:
    "La souscription en ligne n'est pas encore ouverte pour ce produit.",
  INVALID_SELECTION:
    "Votre choix n'est plus valide. Merci de refaire votre devis.",
};

const UNKNOWN_ERROR_MESSAGE =
  "Une erreur est survenue. Merci de réessayer dans quelques instants.";

/** "Souscrire" button: starts a subscription for the signed-in customer. */
export function StartSubscriptionButton({
  productId,
  selection,
}: StartSubscriptionButtonProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [startedPremium, setStartedPremium] = useState<number | null>(null);

  const handleClick = () => {
    setErrorMessage(null);

    startTransition(async () => {
      try {
        const result = await startSubscriptionAction(productId, selection);

        if (result.ok) {
          setStartedPremium(result.premiumAmount);
          return;
        }

        if (result.error === "NOT_SIGNED_IN") {
          // Back to this exact quote step after signing in.
          const query = searchParams.toString();
          const currentUrl = query ? `${pathname}?${query}` : pathname;
          router.push(
            `/auth/signin?callbackUrl=${encodeURIComponent(currentUrl)}`,
          );
          return;
        }

        setErrorMessage(ERROR_MESSAGES[result.error] ?? UNKNOWN_ERROR_MESSAGE);
      } catch {
        setErrorMessage(UNKNOWN_ERROR_MESSAGE);
      }
    });
  };

  if (startedPremium !== null) {
    return (
      <p className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
        Votre souscription est enregistrée. Prime annuelle :{" "}
        <span className="font-bold">
          {formatAutoAmount(startedPremium, "FCFA")}
        </span>
        . La suite du parcours (informations, signature, paiement) arrive
        bientôt.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="primary"
        onClick={handleClick}
        disabled={isPending}
        startIcon={<FileSignature className="h-4 w-4" />}
        className="w-full rounded-lg px-6 py-3 font-semibold sm:w-auto"
      >
        {isPending ? "Un instant…" : "Souscrire"}
      </Button>
      {errorMessage && (
        <p role="alert" className="text-sm text-red-600">
          {errorMessage}
        </p>
      )}
    </div>
  );
}