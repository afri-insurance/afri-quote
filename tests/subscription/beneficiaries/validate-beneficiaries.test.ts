import { describe, expect, it } from "vitest";

import { beneficiaryErrorMessage } from "@/lib/subscription/beneficiary-form-text";
import { validateBeneficiaries } from "@/server/subscription/beneficiaries/validate-beneficiaries";

function line(sharePercent: unknown, overrides: Record<string, unknown> = {}) {
  return { fullName: "Marie Ngono", relationship: "Épouse", sharePercent, ...overrides };
}

const SHARES_NOT_100 = {
  ok: false,
  errors: [{ index: null, field: null, code: "SHARES_NOT_100" }],
};

describe("validateBeneficiaries", () => {
  it.each([
    ["no line", []],
    ["an empty line", [{ fullName: "", relationship: " ", sharePercent: "" }]],
  ])("requires at least one beneficiary: %s", (_label, raw) => {
    expect(validateBeneficiaries(raw)).toEqual({
      ok: false,
      errors: [{ index: null, field: null, code: "NO_BENEFICIARY" }],
    });
    expect(beneficiaryErrorMessage("NO_BENEFICIARY")).toContain("au moins un bénéficiaire");
  });

  it("accepts up to 3 beneficiaries and cleans the values", () => {
    expect(
      validateBeneficiaries([
        line("34 %", { fullName: "  Marie   Ngono " }),
        line("33"),
        line("33", { relationship: "Fils (mineur)" }),
      ]),
    ).toEqual({
      ok: true,
      beneficiaries: [
        { fullName: "Marie Ngono", relationship: "Épouse", sharePercent: 34 },
        { fullName: "Marie Ngono", relationship: "Épouse", sharePercent: 33 },
        { fullName: "Marie Ngono", relationship: "Fils (mineur)", sharePercent: 33 },
      ],
    });
  });

  it.each([[["99"]], [["50", "51"]], [["33", "33", "33"]]])(
    "refuses shares %s that do not make 100",
    (shares) => {
      expect(validateBeneficiaries(shares.map((share) => line(share)))).toEqual(SHARES_NOT_100);
    },
  );

  it.each(["0", "101", "33.5", "-50", "", "abc", 100, null])(
    "refuses the share %s",
    (share) => {
      expect(validateBeneficiaries([line(share)])).toEqual({
        ok: false,
        errors: [{ index: 0, field: "sharePercent", code: "INVALID_SHARE" }],
      });
    },
  );

  it("reports every wrong field with its line", () => {
    const result = validateBeneficiaries([
      line("50"),
      line("50", { fullName: "<b>", relationship: "" }),
    ]);
    expect(result).toEqual({
      ok: false,
      errors: [
        { index: 1, field: "fullName", code: "INVALID_NAME" },
        { index: 1, field: "relationship", code: "INVALID_RELATIONSHIP" },
      ],
    });
  });

  it.each([
    ["nothing", undefined],
    ["not a list", { 0: line("100") }],
    ["4 beneficiaries", ["25", "25", "25", "25"].map((share) => line(share))],
  ])("refuses a form with %s", (_label, raw) => {
    expect(validateBeneficiaries(raw)).toEqual({
      ok: false,
      errors: [{ index: null, field: null, code: "INVALID_FORM" }],
    });
  });

  it("tells the customer that the shares must make 100 %", () => {
    expect(beneficiaryErrorMessage("SHARES_NOT_100")).toContain("100 %");
  });
});
