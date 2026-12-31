import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import { ETUDES_INSURANCE_PRODUCT_DATA } from "@/lib/constants/etudes_insurance";
import { formatEtudesYears } from "@/lib/etudes/calculate-etudes-quote";

import { readEtudesSelection } from "./etudes-selection";
import type { ContractProposalConfig, ProposalContent } from "./types";

function describe(selection: unknown): ProposalContent | null {
  const choice = readEtudesSelection(selection);
  if (!choice) {
    return null;
  }
  const { breakdown, devise } = choice.quote;
  const annuity = formatAutoAmount(breakdown.rente_annuelle, devise);
  const contribution = formatAutoAmount(breakdown.cotisation_mensuelle, devise);
  return {
    capitalByRole: { POLICYHOLDER: annuity },
    guarantees: [
      {
        label: [
          "Décès ou Invalidité Absolue et Définitive (IAD)",
          `Rente éducation versée pendant ${formatEtudesYears(breakdown.duree_service)}`,
          `Cotisation : ${contribution} par mois pendant ${formatEtudesYears(breakdown.duree_paiement)}`,
        ].join("\n"),
        capital: annuity,
        premium: breakdown.cotisation_mensuelle,
      },
    ],
  };
}

/** Shown to the customer when paying and once paid. */
export const ETUDES_PAYMENT_NOTICE =
  "Ce paiement est votre première cotisation mensuelle : il active votre contrat. Les cotisations suivantes seront prélevées séparément.";

/**
 * PROVISIONAL: the DCCM has not given the text of this contract yet. It only
 * repeats the rules of the product sheets.
 */
export const ETUDES_CONTRACT_PROPOSAL: ContractProposalConfig = {
  version: "etudes-projet-provisoire-2",
  title: "Projet de contrat — Afrikids Etudes — Rente Éducation",
  reservation: "Document provisoire — texte à valider, sans valeur contractuelle",
  sections: [
    "SUBSCRIBER",
    "INSURED",
    "BENEFICIARIES",
    "PURPOSE",
    "CONTRACT_LIFE",
    "GUARANTEES",
    "LEGAL",
  ],
  labels: {
    beneficiaries: "Bénéficiaire de la rente",
    cover: "Rente annuelle",
    premium: "Première cotisation",
    total: "Première cotisation mensuelle",
  },
  purpose: ETUDES_INSURANCE_PRODUCT_DATA.description,
  waitingPeriodMonths: null,
  contractLife: [
    { label: "Date d'effet", value: "À la date du paiement" },
    { label: "Durée du contrat", value: "1 an ferme" },
    { label: "Renouvellement", value: "Contrat renouvelable" },
  ],
  legalNotices: [
    "Le paiement en ligne est la première cotisation mensuelle : il active le contrat. Les cotisations suivantes seront prélevées séparément.",
    "L'assuré est le parent ou tuteur qui souscrit le contrat. Le bénéficiaire est l'enfant ; la rente est versée à son école.",
    "L'enfant doit être scolarisé et avoir moins de 21 ans à la souscription.",
    "Ce document est une proposition établie à partir de vos déclarations. Seul le contrat émis par l'assureur fait foi.",
  ],
  describe,
};
