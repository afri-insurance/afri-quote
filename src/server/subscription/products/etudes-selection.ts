import { ETUDES_INSURANCE_PRODUCT_DATA } from "@/lib/constants/etudes_insurance";
import { calculateEtudesQuote } from "@/lib/etudes/calculate-etudes-quote";
import type { EtudesQuoteResult } from "@/types/etudes-insurance";

import { readField } from "../read-field";

/** The rate table can price any annuity, but only this one is offered for now. */
const OFFERED_ANNUITIES: readonly unknown[] = [ETUDES_INSURANCE_PRODUCT_DATA.rente_annuelle];

/** What the customer chose in the quote, as saved with the subscription. */
export type EtudesSelection = {
  /** Age of the policyholder: the price depends on it. */
  age: number;
  /** Years during which the contributions are paid. */
  paymentYears: number;
  /** Years during which the annuity is paid. */
  serviceYears: number;
  /** Yearly annuity, in FCFA. */
  annuity: number;
};

/** Checks a selection and prices it with the quote page's own calculation. */
export function readEtudesSelection(
  raw: unknown,
): { selection: EtudesSelection; quote: EtudesQuoteResult } | null {
  const age = readField(raw, "age");
  const paymentYears = readField(raw, "paymentYears");
  const serviceYears = readField(raw, "serviceYears");
  const annuity = readField(raw, "annuity");
  if (
    typeof age !== "number" ||
    typeof paymentYears !== "number" ||
    typeof serviceYears !== "number" ||
    typeof annuity !== "number" ||
    !OFFERED_ANNUITIES.includes(annuity)
  ) {
    return null;
  }
  const result = calculateEtudesQuote({
    age,
    duree_paiement: paymentYears,
    duree_service: serviceYears,
    rente_annuelle: annuity,
  });
  return result.ok
    ? { selection: { age, paymentYears, serviceYears, annuity }, quote: result.quote }
    : null;
}
