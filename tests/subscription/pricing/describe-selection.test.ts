import { describe, expect, it } from "vitest";

import { describeSelection } from "@/server/subscription/pricing/describe-selection";

describe("describeSelection", () => {
  it("describes an Afri Hemlé selection in words", () => {
    expect(
      describeSelection("hemle", {
        formula: "DUO_PARENT",
        option: "CONFORT",
        withChild: false,
      }),
    ).toEqual([
      { label: "Formule", value: "Duo Parent" },
      { label: "Option", value: "Confort" },
      {
        label: "Personnes couvertes",
        value: "Assuré principal + son père ou sa mère ou un de ses beaux-parents",
      },
      { label: "Solo Enfant", value: "Non" },
    ]);
  });

  it.each([
    ["hemle", { formula: "GOLD", option: "CONFORT", withChild: false }],
    ["hemle", null],
    ["unknown", { formula: "CAPI", option: "ESSENTIEL", withChild: false }],
  ])("returns null for %s / %o", (productId, selection) => {
    expect(describeSelection(productId, selection)).toBeNull();
  });
});