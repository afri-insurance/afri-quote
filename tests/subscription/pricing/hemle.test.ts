import { describe, expect, it } from "vitest";

import { priceHemle } from "@/server/subscription/pricing/hemle";

describe("priceHemle", () => {
  it("prices Capi Essentiel without a child", () => {
    expect(
      priceHemle({ formula: "CAPI", option: "ESSENTIEL", withChild: false }),
    ).toEqual({
      selection: { formula: "CAPI", option: "ESSENTIEL", withChild: false },
      premiumAmount: 4_500,
    });
  });

  it("adds the Solo Enfant premium", () => {
    expect(
      priceHemle({ formula: "CAPI", option: "ESSENTIEL", withChild: true })
        ?.premiumAmount,
    ).toBe(7_000);
  });

  it("prices Duo Parent Confort like the sales sheet (43 000 FCFA)", () => {
    expect(
      priceHemle({ formula: "DUO_PARENT", option: "CONFORT", withChild: false })
        ?.premiumAmount,
    ).toBe(43_000);
  });

  it("ignores any price or extra field sent by the browser", () => {
    const priced = priceHemle({
      formula: "CAPI",
      option: "ESSENTIEL",
      withChild: false,
      premiumAmount: 1,
      admin: true,
    });

    expect(priced?.premiumAmount).toBe(4_500);
    expect(priced?.selection).toEqual({
      formula: "CAPI",
      option: "ESSENTIEL",
      withChild: false,
    });
  });

  it.each([
    ["nothing", undefined],
    ["null", null],
    ["a text", "CAPI"],
    ["a list", ["CAPI", "ESSENTIEL", false]],
    ["a missing field", { formula: "CAPI", option: "ESSENTIEL" }],
    ["withChild as text", { formula: "CAPI", option: "ESSENTIEL", withChild: "true" }],
    ["an unknown formula", { formula: "GOLD", option: "ESSENTIEL", withChild: false }],
    ["an unknown option", { formula: "CAPI", option: "VIP", withChild: false }],
    ["a lowercase formula", { formula: "capi", option: "ESSENTIEL", withChild: false }],
  ])("rejects %s", (_description, rawSelection) => {
    expect(priceHemle(rawSelection)).toBeNull();
  });
});