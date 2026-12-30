import { priceEtudes } from "./etudes";
import { priceHemle } from "./hemle";
import type { PricedSelection, ProductPricer } from "./types";

/** Pricing function of each product, by product id. */
const PRICERS: ReadonlyMap<string, ProductPricer> = new Map([
  ["hemle", priceHemle],
  ["etudes", priceEtudes],
]);

/**
 * Checks and prices a selection for a product.
 * Returns null if the product has no pricing or the selection is invalid.
 */
export function priceSelection(
  productId: string,
  rawSelection: unknown,
): PricedSelection | null {
  const pricer = PRICERS.get(productId);
  return pricer ? pricer(rawSelection) : null;
}