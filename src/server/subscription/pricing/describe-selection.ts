import {
  calculateHemleQuote,
  parseHemleFormuleId,
  parseHemleOptionId,
} from "@/lib/hemle/calculate-hemle-quote";

import { readField } from "../read-field";

/** One line of the summary shown to the customer. */
export interface SelectionLine {
  label: string;
  value: string;
}

/** Afri Hemlé: formula, persons covered, option and Solo Enfant. */
function describeHemle(selection: unknown): SelectionLine[] | null {
  const formula = readField(selection, "formula");
  const option = readField(selection, "option");
  const withChild = readField(selection, "withChild");
  if (
    typeof formula !== "string" ||
    typeof option !== "string" ||
    typeof withChild !== "boolean"
  ) {
    return null;
  }
  const formuleId = parseHemleFormuleId(formula);
  const optionId = parseHemleOptionId(option);
  if (!formuleId || !optionId) {
    return null;
  }
  const quote = calculateHemleQuote({
    formuleId,
    optionId,
    avecEnfant: withChild,
  });
  if (!quote) {
    return null;
  }
  return [
    { label: "Formule", value: quote.breakdown.formuleLabel },
    { label: "Option", value: quote.breakdown.optionLabel },
    { label: "Personnes couvertes", value: quote.breakdown.couverture },
    { label: "Solo Enfant", value: withChild ? "Oui" : "Non" },
  ];
}

const DESCRIBERS: ReadonlyMap<
  string,
  (selection: unknown) => SelectionLine[] | null
> = new Map([["hemle", describeHemle]]);

/**
 * Readable summary of a stored selection, for the subscription page.
 * Returns null if the product or the selection is unknown.
 */
export function describeSelection(
  productId: string,
  selection: unknown,
): SelectionLine[] | null {
  const describe = DESCRIBERS.get(productId);
  return describe ? describe(selection) : null;
}