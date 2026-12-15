import {
  calculateHemleQuote,
  parseHemleFormuleId,
  parseHemleOptionId,
} from "@/lib/hemle/calculate-hemle-quote";

import { readField } from "../read-field";
import type { ProductPricer } from "./types";

/**
 * Prices an Afri Hemlé selection: { formula, option, withChild }.
 * Uses the same tariff as the quote page, but on the server.
 */
export const priceHemle: ProductPricer = (rawSelection) => {
  const formula = readField(rawSelection, "formula");
  const option = readField(rawSelection, "option");
  const withChild = readField(rawSelection, "withChild");

  if (
    typeof formula !== "string" ||
    typeof option !== "string" ||
    typeof withChild !== "boolean"
  ) {
    return null;
  }

  const formuleId = parseHemleFormuleId(formula);
  const optionId = parseHemleOptionId(option);
  if (formuleId === null || optionId === null) {
    return null;
  }

  const quote = calculateHemleQuote({
    formuleId,
    optionId,
    avecEnfant: withChild,
  });
  if (quote === null) {
    return null;
  }

  return {
    selection: { formula: formuleId, option: optionId, withChild },
    premiumAmount: quote.breakdown.prime_totale,
  };
};