import { describe, expect, it } from "vitest";

import {
  buildQuoteWizardSearchParams,
  parseTripDetailsFromSearchParams,
} from "@/lib/travel/quote-wizard-url";
import type { TripDetailsData } from "@/types/travel";

/** Category and zone names, exactly as the insurer gives them. */
const INSURER_ZONES: [TripDetailsData["product_category"], string][] = [
  ["Standard", "Tous les pays africains et îles périphériques, expt le pays de résidence"],
  ["Standard", "Tous les pays membres de l’espace Schengen"],
  ["Standard", "Tous les pays du continent européens et les îles périphériques"],
  ["Standard", "Tous les pays du monde entier, expt le pays de résidence"],
  ["Etudiant", "Tous les pays du monde, expt le pays de résidence"],
  [
    "Pèlerinage",
    "Tous les lieux saints du monde entier, sans distinction de religion, expt ceux situés dans les pays Schengen",
  ],
];

function trip(category: TripDetailsData["product_category"], zone: string): TripDetailsData {
  return {
    product_category: category,
    destination_area: zone,
    destination_country: "France",
    start_date: "2027-02-01",
    end_date: "2027-02-10",
    adult: 1,
  };
}

function toUrl(details: TripDetailsData): URLSearchParams {
  return buildQuoteWizardSearchParams({
    productId: "travel",
    stepIndex: 1,
    trip: details,
    traveler: { oldest_traveler_age: 30 },
  });
}

describe("destination zone in the page address", () => {
  it.each(INSURER_ZONES)("%s: keeps the exact name « %s »", (category, zone) => {
    const url = new URLSearchParams(toUrl(trip(category, zone)).toString());
    expect(parseTripDetailsFromSearchParams(url)).toEqual(trip(category, zone));
  });

  it("repairs older Standard links that used the student world zone", () => {
    const url = toUrl(trip("Standard", "Tous les pays du monde entier, expt le pays de résidence"));
    url.set("dst", "monde");
    expect(parseTripDetailsFromSearchParams(url)?.destination_area).toBe(
      "Tous les pays du monde entier, expt le pays de résidence",
    );
  });
});
