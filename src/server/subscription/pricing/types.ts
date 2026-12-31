/** A customer selection checked and priced by the server. */
export interface PricedSelection {
  /** Cleaned selection, safe to store (only known fields). */
  selection: Record<string, string | number | boolean>;
  /** Amount paid online in FCFA, computed by the server. */
  premiumAmount: number;
}

/**
 * Checks a selection received from the browser and computes its price.
 * Returns null if the selection is invalid.
 */
export type ProductPricer = (rawSelection: unknown) => PricedSelection | null;