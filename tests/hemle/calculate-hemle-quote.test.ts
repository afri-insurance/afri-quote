import { describe, expect, it } from "vitest";

import { calculateHemleQuote } from "@/lib/hemle/calculate-hemle-quote";

describe("calculateHemleQuote", () => {
  it("calcule la prime de la formule Capi Essentiel sans enfant", () => {
    const devis = calculateHemleQuote({
      formuleId: "CAPI",
      optionId: "ESSENTIEL",
      avecEnfant: false,
    });

    expect(devis).not.toBeNull();
    expect(devis?.breakdown.prime_totale).toBe(4_500);
    expect(devis?.breakdown.capital_total).toBe(500_000);
  });

  it("ajoute la prime et le capital de l'option Solo Enfant", () => {
    const devis = calculateHemleQuote({
      formuleId: "CAPI",
      optionId: "ESSENTIEL",
      avecEnfant: true,
    });

    expect(devis?.breakdown.prime_totale).toBe(4_500 + 2_500);
    expect(devis?.breakdown.capital_total).toBe(500_000 + 500_000);
  });

  it("refuse une formule qui n'existe pas", () => {
    const devis = calculateHemleQuote({
      // @ts-expect-error : on teste volontairement une valeur invalide
      formuleId: "FORMULE_INVENTEE",
      optionId: "ESSENTIEL",
      avecEnfant: false,
    });

    expect(devis).toBeNull();
  });
});