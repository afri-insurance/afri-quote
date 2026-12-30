import { describe, expect, it, vi } from "vitest";

import {
  getProduct,
  getSubscribableProduct,
} from "@/server/subscription/products";

/** The switch is read as off, whatever its real value: these tests check what it blocks. */
vi.mock("@/server/subscription/products/hemle", async (importOriginal) => {
  const { HEMLE } = await importOriginal<typeof import("@/server/subscription/products/hemle")>();
  return { HEMLE: { ...HEMLE, onlineSubscriptionEnabled: false } };
});

describe("product configurations", () => {
  it("finds Afri Hemlé by its identifier", () => {
    const hemle = getProduct("hemle");

    expect(hemle?.name).toBe("Afri Hemlé");
    expect(hemle?.company).toBe("AFRILIFE");
  });

  it("accepts 65 at most for every adult (general terms, article 5)", () => {
    const rules = getProduct("hemle")?.ageRules;

    expect(rules?.POLICYHOLDER).toEqual({ min: 18, max: 65 });
    expect(rules?.SPOUSE).toEqual({ min: 18, max: 65 });
    expect(rules?.PARENT).toEqual({ min: 18, max: 65 });
    expect(rules?.CHILD).toEqual({ min: 12, max: 25 });
  });

  it("rejects an unknown or invalid identifier", () => {
    expect(getProduct("made-up-product")).toBeNull();
    expect(getProduct("HEMLE")).toBeNull();
    expect(getProduct(42)).toBeNull();
    expect(getProduct(undefined)).toBeNull();
  });

  it("blocks subscription while the switch is off", () => {
    expect(getProduct("hemle")).not.toBeNull();
    expect(getSubscribableProduct("hemle")).toBeNull();
  });
});