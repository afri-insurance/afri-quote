import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import {
  calculateHemleQuote,
  parseHemleFormuleId,
  parseHemleOptionId,
} from "@/lib/hemle/calculate-hemle-quote";

import { readField } from "../read-field";
import type { ContractProposalConfig, ProposalContent } from "./types";

const COVER = "Décès toutes causes et IAD";
const WAITING_PERIOD_MONTHS = 3;

function describe(selection: unknown): ProposalContent | null {
  const formuleId = parseHemleFormuleId(String(readField(selection, "formula")));
  const optionId = parseHemleOptionId(String(readField(selection, "option")));
  const withChild = readField(selection, "withChild");
  if (!formuleId || !optionId || typeof withChild !== "boolean") {
    return null;
  }
  const quote = calculateHemleQuote({ formuleId, optionId, avecEnfant: withChild });
  if (!quote) {
    return null;
  }

  const { breakdown, devise } = quote;
  // The product sheet gives the capital of each insured person, not a total.
  const capital = formatAutoAmount(breakdown.capital_garanti, devise);
  const child = breakdown.enfant && {
    ...breakdown.enfant,
    capital: formatAutoAmount(breakdown.enfant.capital_garanti, devise),
  };
  return {
    capitalByRole: {
      POLICYHOLDER: capital,
      SPOUSE: capital,
      PARENT: capital,
      ...(child && { CHILD: child.capital }),
    },
    guarantees: [
      {
        label: `${COVER}\nFormule ${breakdown.formuleLabel}, option ${breakdown.optionLabel}`,
        capital: `${capital} par assuré`,
        premium: breakdown.prime_annuelle,
      },
      ...(child
        ? [
            {
              label: `${COVER}\n${child.label}`,
              capital: `${child.capital} par assuré`,
              premium: child.prime_annuelle,
            },
          ]
        : []),
    ],
  };
}

/**
 * Contract proposal of Afri Hemlé, on the official model of its "Conditions
 * Particulières". An online subscription is direct: the "distributeur
 * partenaire" of the model is left out.
 */
export const HEMLE_CONTRACT_PROPOSAL: ContractProposalConfig = {
  version: "hemle-conditions-particulieres-5",
  title: "Conditions Particulières — AFRI HEMLE — Prévoyance Décès",
  reservation: "Proposition — sous réserve d'encaissement de la première prime",
  sections: [
    "SUBSCRIBER",
    "INSURED",
    "BENEFICIARIES",
    "PURPOSE",
    "CONTRACT_LIFE",
    "GUARANTEES",
    "LEGAL",
  ],
  purpose:
    'Le présent contrat AFRI HEMLE a pour objet, en cas de décès toutes causes d\'un assuré couvert pendant la période de garantie, le versement au(x) bénéficiaire(s) d\'un capital forfaitaire dit "Capital Frais Funéraires", fixé par la formule et l\'option souscrites.',
  labels: {
    beneficiaries: "Bénéficiaires en cas de décès",
    cover: "Capital garanti",
    premium: "Prime annuelle",
    total: "Total prime annuelle TTC",
  },
  waitingPeriodMonths: WAITING_PERIOD_MONTHS,
  contractLife: [
    { label: "Date d'effet", value: "À la date du paiement" },
    { label: "Durée du contrat", value: "1 an" },
    { label: "Renouvellement", value: "Par tacite reconduction" },
    { label: "Délai de carence", value: `${WAITING_PERIOD_MONTHS} mois, sauf décès accidentel` },
    { label: "Périodicité de la prime", value: "Annuelle, payable d'avance" },
  ],
  legalNotices: [
    "Le capital forfaitaire est versé intégralement au(x) bénéficiaire(s), quel que soit le montant réel des frais funéraires engagés.",
    "Les garanties cessent notamment en cas de non-paiement de la cotisation, de résiliation, au décès de l'assuré, et au plus tard à la fin de l'année civile où l'assuré atteint 65 ans.",
    "Droit de renonciation : vous disposez d'un délai de 30 jours à compter du premier versement pour renoncer au contrat, dans les conditions prévues par le Code CIMA et les conditions générales.",
    "Conformément au Code CIMA, le contrat ne donne droit ni à participation aux bénéfices, ni à valeur de rachat ou de réduction, ni à avance.",
    "Exclusions : les exclusions applicables sont celles prévues par le Code CIMA et par les conditions générales du produit.",
    "Ce document est une proposition établie à partir de vos déclarations. Seul le contrat émis par l'assureur fait foi.",
  ],
  describe,
};
