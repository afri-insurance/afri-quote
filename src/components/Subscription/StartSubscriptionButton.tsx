"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FileSignature } from "lucide-react";

import Button from "@/components/ui/button/Button";
import { startSubscriptionAction } from "@/actions/subscription.actions";

interface StartSubscriptionButtonProps {
  productId: string;
  /** What the customer selected. The server re-checks it and computes the price. */
  selection: Record<string, string | number | boolean>;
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
  /** Subscription already signed with another choice, to resume instead. */
  const [signedHref, setSignedHref] = useState<string | null>(null);

  const handleClick = () => {
    setErrorMessage(null);
    setSignedHref(null);

    startTransition(async () => {
      try {
        const result = await startSubscriptionAction(productId, selection);

        if (result.ok) {
          const href = `/souscription/${encodeURIComponent(result.subscriptionId)}`;
          // Never take the customer to another choice without saying so.
          if (result.keptSignedChoice) {
            setSignedHref(href);
          } else {
            router.push(href);
          }
          return;
        }

        if (result.error === "NOT_SIGNED_IN") {
          // Most visitors have no account: the sign-up page also links to the
          // sign-in one. Both come back to this exact quote step.
          const query = searchParams.toString();
          const currentUrl = query ? `${pathname}?${query}` : pathname;
          router.push(
            `/auth/signup?callbackUrl=${encodeURIComponent(currentUrl)}`,
          );
          return;
        }

        setErrorMessage(ERROR_MESSAGES[result.error] ?? UNKNOWN_ERROR_MESSAGE);
      } catch {
        setErrorMessage(UNKNOWN_ERROR_MESSAGE);
      }
    });
  };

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
      {signedHref && (
        <p role="alert" className="text-sm text-slate-700">
          Vous avez déjà signé une souscription pour ce produit, avec un autre choix.
          Votre nouveau choix n&apos;a pas été enregistré.{" "}
          <Link href={signedHref} className="font-semibold text-brand-primary underline">
            Reprendre ma souscription signée
          </Link>
        </p>
      )}
    </div>
  );
}