import {
  calculateHemleQuote,
  parseHemleFormuleId,
  parseHemleOptionId,
} from "@/lib/hemle/calculate-hemle-quote";

import type { ProductPricer } from "./types";

/** Reads one field of an unknown object, or undefined. */
function readField(raw: unknown, field: string): unknown {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return undefined;
  }
  return Object.hasOwn(raw, field)
    ? (raw as Record<string, unknown>)[field]
    : undefined;
}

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