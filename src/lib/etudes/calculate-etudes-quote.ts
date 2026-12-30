import { ETUDES_INSURANCE_PRODUCT_DATA } from "@/lib/constants/etudes_insurance";
import {
  ETUDE_ENFANT_AGE_FIN_COTISATION,
  ETUDE_ENFANT_AGE_MAX,
  ETUDE_ENFANT_AGE_MIN,
  ETUDE_ENFANT_BAREME,
  ETUDE_ENFANT_DUREES_SERVICE,
  ETUDE_ENFANT_PAIEMENT_MAX,
  ETUDE_ENFANT_PAIEMENT_MIN,
  ETUDE_ENFANT_RENTE_REFERENCE,
} from "@/lib/etudes/etude-enfant-bareme";
import type {
  EtudesQuoteBreakdown,
  EtudesQuoteCalculation,
  EtudesQuoteErrorCode,
  EtudesQuoteFormInput,
} from "@/types/etudes-insurance";

const DATA = ETUDES_INSURANCE_PRODUCT_DATA;

function isValidAge(age: number): boolean {
  return (
    Number.isInteger(age) &&
    age >= ETUDE_ENFANT_AGE_MIN &&
    age <= ETUDE_ENFANT_AGE_MAX
  );
}

/** Contributions must end at 65, so older customers get a shorter maximum. */
export function getEtudesDureePaiementMax(age: number): number {
  return Math.min(
    ETUDE_ENFANT_PAIEMENT_MAX,
    ETUDE_ENFANT_AGE_FIN_COTISATION - age,
  );
}

function fail(
  code: EtudesQuoteErrorCode,
  message: string,
): EtudesQuoteCalculation {
  return { ok: false, error: { code, message } };
}

/**
 * Reads the monthly contribution in the official rate table, in proportion to
 * the annuity (the table is for 1 000 000 FCFA), rounded to the nearest franc.
 */
export function calculateEtudesQuote(
  input: EtudesQuoteFormInput,
): EtudesQuoteCalculation {
  const { age, duree_paiement, duree_service } = input;
  const rente = input.rente_annuelle ?? DATA.rente_annuelle;

  if (!isValidAge(age)) {
    return fail(
      "INVALID_AGE",
      `L'âge à la souscription doit être compris entre ${ETUDE_ENFANT_AGE_MIN} et ${ETUDE_ENFANT_AGE_MAX} ans.`,
    );
  }

  const dureePaiementMax = getEtudesDureePaiementMax(age);
  if (
    !Number.isInteger(duree_paiement) ||
    duree_paiement < ETUDE_ENFANT_PAIEMENT_MIN ||
    duree_paiement > dureePaiementMax
  ) {
    return fail(
      "INVALID_DUREE_PAIEMENT",
      dureePaiementMax === ETUDE_ENFANT_PAIEMENT_MIN
        ? `À ${age} ans, la durée de paiement doit être de ${ETUDE_ENFANT_PAIEMENT_MIN} ans.`
        : `À ${age} ans, la durée de paiement doit être comprise entre ${ETUDE_ENFANT_PAIEMENT_MIN} et ${dureePaiementMax} ans.`,
    );
  }

  const cotisationMensuelle =
    ETUDE_ENFANT_BAREME[duree_service]?.[age]?.[
      duree_paiement - ETUDE_ENFANT_PAIEMENT_MIN
    ];
  if (cotisationMensuelle == null) {
    return fail(
      "INVALID_DUREE_SERVICE",
      "La durée de service de la rente doit être de 3, 4 ou 5 ans.",
    );
  }

  if (!Number.isInteger(rente) || rente <= 0) {
    return fail("INVALID_RENTE", "Le montant de la rente annuelle n'est pas valide.");
  }

  return {
    ok: true,
    quote: {
      productName: DATA.document_info.titre,
      devise: DATA.document_info.devise,
      breakdown: {
        age,
        duree_paiement,
        duree_service,
        rente_annuelle: rente,
        cotisation_mensuelle: Math.round(
          (cotisationMensuelle * rente) / ETUDE_ENFANT_RENTE_REFERENCE,
        ),
      },
    },
  };
}

/** What the customer pays online: the contributions of the first year. */
export function getEtudesFirstAnnualContribution({
  cotisation_mensuelle,
}: Pick<EtudesQuoteBreakdown, "cotisation_mensuelle">): number {
  return 12 * cotisation_mensuelle;
}

export function formatEtudesYears(years: number): string {
  return `${years} ans`;
}

function toYearOptions(
  years: readonly number[],
): { value: string; label: string }[] {
  return years.map((year) => ({
    value: String(year),
    label: formatEtudesYears(year),
  }));
}

function range(min: number, max: number): number[] {
  return Array.from({ length: Math.max(0, max - min + 1) }, (_, i) => min + i);
}

export function getEtudesAgeOptions() {
  return toYearOptions(range(ETUDE_ENFANT_AGE_MIN, ETUDE_ENFANT_AGE_MAX));
}

export function getEtudesDureePaiementOptions(age: number) {
  if (!isValidAge(age)) return [];
  return toYearOptions(
    range(ETUDE_ENFANT_PAIEMENT_MIN, getEtudesDureePaiementMax(age)),
  );
}

export function getEtudesDureeServiceOptions() {
  return toYearOptions(ETUDE_ENFANT_DUREES_SERVICE);
}
