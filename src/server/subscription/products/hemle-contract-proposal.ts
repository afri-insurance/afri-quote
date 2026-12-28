import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import {
  calculateHemleQuote,
  parseHemleFormuleId,
  parseHemleOptionId,
} from "@/lib/hemle/calculate-hemle-quote";

import { readField } from "../read-field";
import type { ContractProposalConfig, ProposalContent } from "./types";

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
        label: `Capital Frais Funéraires\nFormule ${breakdown.formuleLabel}, option ${breakdown.optionLabel}`,
        capital: `${capital} par assuré`,
        premium: breakdown.prime_annuelle,
      },
      ...(child
        ? [
            {
              label: `Capital Frais Funéraires\n${child.label}`,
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
  version: "hemle-conditions-particulieres-1",
  title: "Conditions Particulières — AFRI HEMLE — Prévoyance Décès",
  reservation: "Proposition — sous réserve d'encaissement de la première prime",
  sections: [
    "SUBSCRIBER",
    "INSURED",
    "BENEFICIARIES",
    "CONTRACT_LIFE",
    "GUARANTEES",
    "LEGAL",
  ],
  contractLife: [
    { label: "Date d'effet", value: "À confirmer lors de l'émission du contrat" },
    { label: "Durée du contrat", value: "1 an" },
    { label: "Renouvellement", value: "Par tacite reconduction" },
    { label: "Délai de carence", value: "3 mois, sauf décès accidentel" },
    { label: "Périodicité de la prime", value: "Annuelle, payable d'avance" },
  ],
  legalNotices: [
    "Droit de renonciation : vous disposez d'un délai de 30 jours pour renoncer au contrat, dans les conditions prévues par le Code CIMA et les conditions générales.",
    "Rachat et réduction : le contrat ne comporte ni valeur de rachat ni valeur de réduction (Code CIMA).",
    "Exclusions : les exclusions applicables sont celles prévues par le Code CIMA et par les conditions générales du produit.",
    "Ce document est une proposition établie à partir de vos déclarations. Seul le contrat émis par l'assureur fait foi.",
  ],
  describe,
};
