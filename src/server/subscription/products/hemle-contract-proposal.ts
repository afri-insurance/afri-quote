import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import {
  calculateHemleQuote,
  parseHemleFormuleId,
  parseHemleOptionId,
} from "@/lib/hemle/calculate-hemle-quote";
import { HEMLE_INSURANCE_DATA } from "@/lib/constants/hemle_insurance";

import { describeSelection } from "../pricing/describe-selection";
import { readField } from "../read-field";
import type { ContractProposalConfig, ProposalContent } from "./types";

/** Not in the product sheets yet: printed as such, never invented. */
const NOT_PROVIDED = "À préciser";
const TO_CONFIRM = "À confirmer lors de l'émission du contrat";

function describe(selection: unknown): ProposalContent | null {
  const characteristics = describeSelection("hemle", selection);
  const formuleId = parseHemleFormuleId(String(readField(selection, "formula")));
  const optionId = parseHemleOptionId(String(readField(selection, "option")));
  if (!characteristics || !formuleId || !optionId) {
    return null;
  }
  const quote = calculateHemleQuote({
    formuleId,
    optionId,
    avecEnfant: readField(selection, "withChild") === true,
  });
  if (!quote) {
    return null;
  }

  const { breakdown, devise } = quote;
  const covers = [
    {
      label: `Formule ${breakdown.formuleLabel}, option ${breakdown.optionLabel}`,
      capital: breakdown.capital_garanti,
      premium: breakdown.prime_annuelle,
    },
    ...(breakdown.enfant
      ? [
          {
            label: breakdown.enfant.label,
            capital: breakdown.enfant.capital_garanti,
            premium: breakdown.enfant.prime_annuelle,
          },
        ]
      : []),
  ];
  return {
    characteristics,
    guarantees: covers.map((cover) => ({
      label: `Capital Frais Funéraires\n${cover.label}`,
      capital: `${formatAutoAmount(cover.capital, devise)} par assuré`,
      deductible: NOT_PROVIDED,
      premium: cover.premium,
    })),
    premiumLines: covers.map((cover) => ({
      label: cover.label,
      amount: cover.premium,
    })),
  };
}

/**
 * PROVISIONAL contract proposal of Afri Hemlé.
 * The official model and the legal wording will be provided by the DCCM.
 */
export const HEMLE_CONTRACT_PROPOSAL: ContractProposalConfig = {
  version: "hemle-proposition-provisoire-1",
  title: "Proposition de contrat - Conditions particulières",
  sections: ["GENERAL", "INSURED", "PRODUCT", "GUARANTEES", "PREMIUM", "LEGAL"],
  generalLines: [
    { label: "Date d'effet", value: TO_CONFIRM },
    { label: "Durée du contrat", value: TO_CONFIRM },
    { label: "Périodicité de la prime", value: "Annuelle" },
  ],
  description: HEMLE_INSURANCE_DATA.description,
  legalNotices: [
    "Ce document est une proposition établie à partir de vos déclarations. Il ne constitue pas le contrat d'assurance et ne vaut pas attestation d'assurance.",
    "La proposition est faite sous réserve de l'acceptation du dossier par l'assureur et du paiement de la prime. Seul le contrat émis par l'assureur fait foi.",
    "Les garanties s'exercent dans les conditions et limites prévues par les conditions générales du produit, dont vous devez prendre connaissance avant de signer.",
    "Toute fausse déclaration peut entraîner la nullité du contrat.",
    "Vos données personnelles sont utilisées par l'assureur pour la gestion de votre contrat.",
  ],
  describe,
};
