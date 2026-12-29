import { describe, expect, it } from "vitest";

import { calculateHemleQuote } from "@/lib/hemle/calculate-hemle-quote";

describe("calculateHemleQuote", () => {
  it("computes the Capi Essentiel premium without a child", () => {
    const quote = calculateHemleQuote({
      formuleId: "CAPI",
      optionId: "ESSENTIEL",
      avecEnfant: false,
    });

    expect(quote).not.toBeNull();
    expect(quote?.breakdown.prime_totale).toBe(4_500);
    expect(quote?.breakdown.capital_total).toBe(500_000);
  });

  it("adds the Solo Enfant premium and capital", () => {
    const quote = calculateHemleQuote({
      formuleId: "CAPI",
      optionId: "ESSENTIEL",
      avecEnfant: true,
    });

    expect(quote?.breakdown.prime_totale).toBe(4_500 + 2_500);
    expect(quote?.breakdown.capital_total).toBe(500_000 + 500_000);
  });

  it("rejects a formula that does not exist", () => {
    const quote = calculateHemleQuote({
      // @ts-expect-error: deliberately testing an invalid value
      formuleId: "FORMULE_INVENTEE",
      optionId: "ESSENTIEL",
      avecEnfant: false,
    });

    expect(quote).toBeNull();
  });
});