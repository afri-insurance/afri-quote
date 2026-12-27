"use client";

import { QuoteDownloadStep } from "@/components/Quote/sections/QuoteDownloadStep";
import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import { formatEtudesYears } from "@/lib/etudes/calculate-etudes-quote";
import { buildQuoteDocument } from "@/lib/quote/download-quote-document";
import type { EtudesQuoteResult } from "@/types/etudes-insurance";

interface EtudesQuoteDevisStepProps {
  quote: EtudesQuoteResult;
  onBack: () => void;
}

export function EtudesQuoteDevisStep({
  quote,
  onBack,
}: EtudesQuoteDevisStepProps) {
  const { breakdown } = quote;
  const amount = formatAutoAmount(
    breakdown.cotisation_mensuelle,
    quote.devise,
  );

  const lines: Array<{ label: string; value: string }> = [
    { label: "Produit", value: quote.productName },
    {
      label: "Rente annuelle",
      value: formatAutoAmount(breakdown.rente_annuelle, quote.devise),
    },
    {
      label: "Âge du souscripteur",
      value: formatEtudesYears(breakdown.age),
    },
    {
      label: "Durée de paiement des cotisations",
      value: formatEtudesYears(breakdown.duree_paiement),
    },
    {
      label: "Durée de service de la rente",
      value: formatEtudesYears(breakdown.duree_service),
    },
    { label: "Cotisation mensuelle", value: amount },
  ];

  const documentContent = buildQuoteDocument({
    title: "DEVIS Afrikids Etudes – RENTE ÉDUCATION",
    productLabel: quote.productName,
    lines,
    amountLabel: "Cotisation mensuelle",
    amountValue: amount,
  });

  return (
    <QuoteDownloadStep
      filename="devis-afrikids-etudes.txt"
      documentContent={documentContent}
      summaryAmountLabel="Cotisation mensuelle"
      summaryAmountValue={amount}
      onBack={onBack}
    />
  );
}
