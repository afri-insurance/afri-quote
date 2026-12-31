import { readEtudesSelection } from "../products/etudes-selection";
import type { ProductPricer } from "./types";

/**
 * Prices an Afrikids Etudes selection: { age, paymentYears, serviceYears, annuity }.
 * Decision of the DCCM: the customer pays the first monthly contribution
 * online. The next ones are not collected by the website.
 */
export const priceEtudes: ProductPricer = (rawSelection) => {
  const choice = readEtudesSelection(rawSelection);
  return choice && {
    selection: choice.selection,
    premiumAmount: choice.quote.breakdown.cotisation_mensuelle,
  };
};
