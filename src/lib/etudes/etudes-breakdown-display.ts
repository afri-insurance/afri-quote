import type { QuoteAmountBreakdownRow } from "@/components/Quote/layout/QuoteAmountBreakdownTable";
import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import { formatEtudesYears } from "@/lib/etudes/calculate-etudes-quote";
import type { EtudesQuoteBreakdown } from "@/types/etudes-insurance";

export function getEtudesBreakdownTableRows(
  breakdown: EtudesQuoteBreakdown,
  devise: string,
): QuoteAmountBreakdownRow[] {
  return [
    {
      label: "Rente annuelle",
      value: formatAutoAmount(breakdown.rente_annuelle, devise),
    },
    {
      label: "Durée de paiement des cotisations",
      value: formatEtudesYears(breakdown.duree_paiement),
    },
    {
      label: "Durée de service de la rente",
      value: formatEtudesYears(breakdown.duree_service),
    },
    {
      label: "Cotisation mensuelle",
      value: formatAutoAmount(breakdown.cotisation_mensuelle, devise),
      highlight: true,
    },
  ];
}
