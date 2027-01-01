"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { changeSubscriptionChoiceAction } from "@/actions/subscription.actions";
import { EtudesQuoteFormStep } from "@/components/EtudesQuote/sections/EtudesQuoteFormStep";
import { HemleQuoteFormStep } from "@/components/HemleQuote/sections/HemleQuoteFormStep";
import { parseHemleFormuleId, parseHemleOptionId } from "@/lib/hemle/calculate-hemle-quote";

type Selection = Record<string, string | number | boolean>;

interface ChangeChoiceFormProps {
  subscriptionId: string;
  productId: string;
  /** Current choice, or null if it is not offered any more. */
  selection: Selection | null;
}

/** Messages shown to the customer, by error code. */
const ERROR_MESSAGES: Record<string, string> = {
  NOT_SIGNED_IN: "Votre session a expiré. Merci de vous reconnecter.",
  NOT_EDITABLE: "Cette souscription est déjà signée : vos choix ne peuvent plus être modifiés.",
  PRODUCT_UNAVAILABLE: "La souscription en ligne n'est pas ouverte pour ce produit.",
  INVALID_SELECTION: "Ce choix n'est pas valide. Merci de le vérifier.",
};

const UNKNOWN_ERROR_MESSAGE =
  "Une erreur est survenue. Merci de réessayer dans quelques instants.";

function hemleFormOf(selection: Selection | null) {
  const formuleId = parseHemleFormuleId(String(selection?.formula));
  const optionId = parseHemleOptionId(String(selection?.option));
  return formuleId && optionId
    ? { formuleId, optionId, avecEnfant: selection?.withChild === true }
    : null;
}

function etudesFormOf(selection: Selection | null) {
  return selection
    ? {
        age: Number(selection.age),
        duree_paiement: Number(selection.paymentYears),
        duree_service: Number(selection.serviceYears),
      }
    : null;
}

/** The form of the quote page, filled with the current choice of the subscription. */
export function ChangeChoiceForm({
  subscriptionId,
  productId,
  selection,
}: ChangeChoiceFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const save = (newSelection: Selection) => {
    setErrorMessage(null);
    startTransition(async () => {
      try {
        // The server computes the price and checks everything again.
        const result = await changeSubscriptionChoiceAction(subscriptionId, newSelection);
        if (result.ok) {
          // The persons to insure may not be the same with the new choice.
          router.push(`/souscription/${encodeURIComponent(subscriptionId)}`);
        } else {
          setErrorMessage(ERROR_MESSAGES[result.error] ?? UNKNOWN_ERROR_MESSAGE);
        }
      } catch {
        setErrorMessage(UNKNOWN_ERROR_MESSAGE);
      }
    });
  };

  const button = { submitLabel: "Enregistrer mes choix", isSubmitting: isPending };

  return (
    <div className="space-y-4">
      {productId === "hemle" && (
        <HemleQuoteFormStep
          {...button}
          initialForm={hemleFormOf(selection)}
          onSubmit={(form) =>
            save({
              formula: form.formuleId,
              option: form.optionId,
              withChild: form.avecEnfant,
            })
          }
        />
      )}
      {productId === "etudes" && (
        <EtudesQuoteFormStep
          {...button}
          initialForm={etudesFormOf(selection)}
          onSubmit={(form, quote) =>
            save({
              age: form.age,
              paymentYears: form.duree_paiement,
              serviceYears: form.duree_service,
              annuity: quote.breakdown.rente_annuelle,
            })
          }
        />
      )}
      {errorMessage && (
        <p role="alert" className="text-sm text-red-600">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
