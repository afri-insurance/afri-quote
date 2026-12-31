import type { ProductConfig } from "../products/types";

/**
 * Ages accepted for a subscription. When the price depends on the age, the
 * policyholder must have exactly the age of the quote.
 */
export function getAgeRules(
  product: Pick<ProductConfig, "ageRules" | "pricedAge">,
  selection: unknown,
): ProductConfig["ageRules"] {
  const age = product.pricedAge?.(selection) ?? null;
  return age === null
    ? product.ageRules
    : { ...product.ageRules, POLICYHOLDER: { min: age, max: age } };
}
