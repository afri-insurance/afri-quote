import { describe, expect, it } from "vitest";

import {
  getProduct,
  getSubscribableProduct,
} from "@/server/subscription/products";

describe("product configurations", () => {
  it("finds Afri Hemlé by its identifier", () => {
    const hemle = getProduct("hemle");

    expect(hemle?.name).toBe("Afri Hemlé");
    expect(hemle?.company).toBe("AFRILIFE");
  });

  it("uses the ages from the Hemlé sales sheet", () => {
    const rules = getProduct("hemle")?.ageRules;

    expect(rules?.POLICYHOLDER).toEqual({ min: 18, max: 64 });
    expect(rules?.PARENT?.max).toBe(70);
    expect(rules?.CHILD).toEqual({ min: 12, max: 25 });
  });

  it("rejects an unknown or invalid identifier", () => {
    expect(getProduct("made-up-product")).toBeNull();
    expect(getProduct("HEMLE")).toBeNull();
    expect(getProduct(42)).toBeNull();
    expect(getProduct(undefined)).toBeNull();
  });

  it("blocks subscription while the switch is off", () => {
    expect(getProduct("hemle")?.onlineSubscriptionEnabled).toBe(false);
    expect(getSubscribableProduct("hemle")).toBeNull();
  });
});