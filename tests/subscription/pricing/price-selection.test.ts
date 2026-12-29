import { describe, expect, it } from "vitest";

import { priceSelection } from "@/server/subscription/pricing";

describe("priceSelection", () => {
  it("uses the pricing of the requested product", () => {
    expect(
      priceSelection("hemle", {
        formula: "CAPI",
        option: "ESSENTIEL",
        withChild: false,
      })?.premiumAmount,
    ).toBe(4_500);
  });

  it.each(["unknown-product", "HEMLE", "__proto__", "constructor", "toString"])(
    "has no pricing for %s",
    (productId) => {
      expect(priceSelection(productId, {})).toBeNull();
    },
  );
});