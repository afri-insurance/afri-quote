import { describe, expect, it } from "vitest";

import {
  calculateEtudesQuote,
  getEtudesFirstAnnualContribution,
  getEtudesAgeOptions,
  getEtudesDureePaiementOptions,
  getEtudesDureeServiceOptions,
} from "@/lib/etudes/calculate-etudes-quote";
import {
  buildEtudesQuoteWizardSearchParams,
  parseEtudesQuoteSessionFromSearchParams,
} from "@/lib/etudes/etudes-quote-wizard-url";

function calculate(age: number, duree_paiement: number, duree_service: number) {
  return calculateEtudesQuote({ age, duree_paiement, duree_service });
}

function monthlyContribution(age: number, paiement: number, service: number) {
  const result = calculate(age, paiement, service);
  return result.ok ? result.quote.breakdown.cotisation_mensuelle : null;
}

function errorCode(age: number, paiement: number, service: number) {
  const result = calculate(age, paiement, service);
  return result.ok ? null : result.error.code;
}

describe("calculateEtudesQuote", () => {
  // Amounts typed by hand from the rate table, never read from it here.
  it.each([
    [20, 5, 3, 56_542],
    [20, 20, 3, 13_648],
    [24, 10, 3, 27_381],
    [28, 5, 3, 56_676],
    [40, 10, 4, 37_176],
    [50, 15, 5, 35_404],
    [60, 5, 5, 96_676],
  ])(
    "reads the cell for age %i, %i years of payment, %i years of service",
    (age, paiement, service, expected) => {
      expect(monthlyContribution(age, paiement, service)).toBe(expected);
    },
  );

  it("always quotes the fixed annuity of 1 000 000 FCFA", () => {
    const result = calculate(30, 10, 4);
    expect(result.ok && result.quote.breakdown.rente_annuelle).toBe(1_000_000);
  });

  it("prices another annuity in proportion, rounded to the franc", () => {
    const monthly = (rente_annuelle: number) => {
      const result = calculateEtudesQuote({
        age: 40,
        duree_paiement: 10,
        duree_service: 4,
        rente_annuelle,
      });
      return result.ok ? result.quote.breakdown.cotisation_mensuelle : result.error.code;
    };
    expect(monthly(2_000_000)).toBe(74_352);
    expect(monthly(333_333)).toBe(12_392);
    expect(monthly(0)).toBe("INVALID_RENTE");
    expect(monthly(Number.NaN)).toBe("INVALID_RENTE");
  });

  it("counts twelve contributions for the first year", () => {
    expect(getEtudesFirstAnnualContribution({ cotisation_mensuelle: 37_176 })).toBe(446_112);
  });

  it("finds an amount for every combination offered by the form", () => {
    let count = 0;
    for (const service of getEtudesDureeServiceOptions()) {
      for (const age of getEtudesAgeOptions()) {
        for (const paiement of getEtudesDureePaiementOptions(
          Number(age.value),
        )) {
          expect(
            monthlyContribution(
              Number(age.value),
              Number(paiement.value),
              Number(service.value),
            ),
          ).toBeGreaterThan(0);
          count += 1;
        }
      }
    }
    expect(count).toBe(1608);
  });

  it.each([19, 61, 30.5, Number.NaN])("refuses the age %d", (age) => {
    expect(errorCode(age, 5, 3)).toBe("INVALID_AGE");
  });

  it.each([
    [30, 4],
    [30, 21],
    [30, 7.5],
    [30, Number.NaN],
    [46, 20],
    [60, 6],
  ])("refuses at age %d a payment of %d years", (age, paiement) => {
    expect(errorCode(age, paiement, 3)).toBe("INVALID_DUREE_PAIEMENT");
  });

  it.each([2, 6, 10, 3.5, Number.NaN])(
    "refuses a service of %d years",
    (service) => {
      expect(errorCode(30, 10, service)).toBe("INVALID_DUREE_SERVICE");
    },
  );

  it("tells the customer the longest payment allowed at their age", () => {
    const result = calculate(50, 16, 3);
    expect(!result.ok && result.error.message).toBe(
      "À 50 ans, la durée de paiement doit être comprise entre 5 et 15 ans.",
    );
  });
});

describe("getEtudesDureePaiementOptions", () => {
  it.each([
    [20, 20],
    [45, 20],
    [46, 19],
    [60, 5],
  ])("at age %i goes from 5 up to %i years", (age, max) => {
    const values = getEtudesDureePaiementOptions(age).map((o) => o.value);
    expect(values[0]).toBe("5");
    expect(values.at(-1)).toBe(String(max));
  });
});

describe("parseEtudesQuoteSessionFromSearchParams", () => {
  it("finds the same quote again from the URL", () => {
    const form = { age: 50, duree_paiement: 15, duree_service: 5 };
    const sp = buildEtudesQuoteWizardSearchParams({ stepCode: "x", form });
    const { session, error } = parseEtudesQuoteSessionFromSearchParams(sp);
    expect(error).toBeNull();
    expect(session?.form).toEqual(form);
    expect(session?.quote.breakdown.cotisation_mensuelle).toBe(35_404);
  });

  it("explains a URL changed by hand", () => {
    const { session, error } = parseEtudesQuoteSessionFromSearchParams(
      new URLSearchParams("etage=60&etpaie=20&etduree=3"),
    );
    expect(session).toBeNull();
    expect(error?.code).toBe("INVALID_DUREE_PAIEMENT");
  });

  it("starts again without an error from a link of the former form", () => {
    expect(
      parseEtudesQuoteSessionFromSearchParams(
        new URLSearchParams("etrente=1000000&etduree=15"),
      ),
    ).toEqual({ session: null, error: null });
  });
});
