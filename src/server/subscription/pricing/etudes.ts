import { getEtudesFirstAnnualContribution } from "@/lib/etudes/calculate-etudes-quote";

import { readEtudesSelection } from "../products/etudes-selection";
import type { ProductPricer } from "./types";

/**
 * Prices an Afrikids Etudes selection: { age, paymentYears, serviceYears, annuity }.
 * ASSUMPTION to be confirmed by the DCCM: the customer pays the first annual
 * contribution online. The next ones are not collected by the website.
 */
export const priceEtudes: ProductPricer = (rawSelection) => {
  const choice = readEtudesSelection(rawSelection);
  return choice && {
    selection: choice.selection,
    premiumAmount: getEtudesFirstAnnualContribution(choice.quote.breakdown),
  };
};
