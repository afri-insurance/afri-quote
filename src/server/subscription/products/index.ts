import { ETUDES } from "./etudes";
import { HEMLE } from "./hemle";
import type { ProductConfig } from "./types";

/** All products known for online subscription. */
const PRODUCTS: readonly ProductConfig[] = [HEMLE, ETUDES];

/**
 * Returns a product configuration from its identifier,
 * or null if the identifier is unknown.
 */
export function getProduct(id: unknown): ProductConfig | null {
  if (typeof id !== "string") {
    return null;
  }
  return PRODUCTS.find((product) => product.id === id) ?? null;
}

/** Returns the product only if its online subscription is enabled. */
export function getSubscribableProduct(id: unknown): ProductConfig | null {
  const product = getProduct(id);
  return product?.onlineSubscriptionEnabled ? product : null;
}