import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import { ETUDES_INSURANCE_PRODUCT_DATA } from "@/lib/constants/etudes_insurance";
import { formatEtudesYears } from "@/lib/etudes/calculate-etudes-quote";
import { ETUDE_ENFANT_AGE_MAX, ETUDE_ENFANT_AGE_MIN } from "@/lib/etudes/etude-enfant-bareme";

import { readEtudesSelection } from "./etudes-selection";
import type { ContractProposalConfig, ProposalContent } from "./types";

function describe(selection: unknown): ProposalContent | null {
  const choice = readEtudesSelection(selection);
  if (!choice) {
    return null;
  }
  const { breakdown, devise } = choice.quote;
  const annuity = formatAutoAmount(breakdown.rente_annuelle, devise);
  const maximum = formatAutoAmount(ETUDES_INSURANCE_PRODUCT_DATA.rente_annuelle, devise);
  const contribution = formatAutoAmount(breakdown.cotisation_mensuelle, devise);
  return {
    capitalByRole: { POLICYHOLDER: annuity },
    guarantees: [
      {
        label: [
          "Décès toutes causes ou Invalidité Absolue et Définitive (IAD)",
          `Rente annuelle versée à l'école pendant ${formatEtudesYears(breakdown.duree_service)} (montant choisi, jusqu'à ${maximum} par an)`,
          `Cotisation mensuelle (barème officiel) : ${contribution} pendant ${formatEtudesYears(breakdown.duree_paiement)}`,
        ].join("\n"),
        capital: annuity,
        premium: breakdown.cotisation_mensuelle,
      },
    ],
  };
}

/** Shown to the customer when paying and once paid. */
export const ETUDES_PAYMENT_NOTICE =
  "Cette cotisation mensuelle active votre contrat. Nos services vous contacteront pour le règlement des cotisations suivantes.";

/** Contract proposal of Afrikids Etudes: "Conditions Particulières" given by the company. */
export const ETUDES_CONTRACT_PROPOSAL: ContractProposalConfig = {
  version: "etudes-conditions-particulieres-1",
  title: "Conditions Particulières — AFRIKIDS ÉTUDES — Rente Éducation",
  reservation:
    "Proposition — sous réserve d'encaissement de la première cotisation mensuelle",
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
    premium: "Cotisation mensuelle",
    total: "Première cotisation mensuelle",
  },
  purpose:
    "En cas de décès toutes causes ou d'invalidité absolue et définitive (IAD) du parent assuré pendant la période de garantie, AFRILIFE Insurance verse une rente annuelle à l'établissement scolaire de l'enfant bénéficiaire, pendant la durée de service choisie, afin d'assurer la continuité de sa scolarité.",
  waitingPeriodMonths: null,
  contractLife: [
    { label: "Date d'effet", value: "À la date du paiement" },
    { label: "Durée du contrat", value: "1 an, renouvelable par tacite reconduction" },
    { label: "Durée de service de la rente", value: "3, 4 ou 5 ans" },
    {
      label: "Durée de paiement",
      value: "5 à 20 ans (au plus tard aux 65 ans du souscripteur)",
    },
    { label: "Périodicité de la cotisation", value: "Mensuelle" },
    {
      label: "Cotisations suivantes",
      value:
        "Le souscripteur est contacté par les services d'AFRILIFE pour leur règlement",
    },
  ],
  legalNotices: [
    "La rente est versée directement à l'établissement scolaire désigné à la souscription.",
    // The ages of the rate table: what the website accepts.
    `Souscription : parent/tuteur âgé de ${ETUDE_ENFANT_AGE_MIN} à ${ETUDE_ENFANT_AGE_MAX} ans ; enfant scolarisé de moins de 21 ans.`,
    "Droit de renonciation : 30 jours à compter du premier versement (Code CIMA et conditions générales).",
    "Exclusions : élève sanctionné disciplinairement par l'établissement ; exclusions prévues par le Code CIMA et les conditions générales.",
    "Documents en cas de sinistre : bulletin d'adhésion + acte de décès ; certificat médical en cas d'invalidité ; certificats de vie et de scolarité du bénéficiaire.",
    "Règlement : la rente est réglée sous 14 jours une fois le dossier complet ; les rentes annuelles sont versées au plus tard fin septembre de chaque année.",
    "Ce document est une proposition établie à partir des déclarations du souscripteur. Seul le contrat émis par l'assureur fait foi.",
  ],
  describe,
};
