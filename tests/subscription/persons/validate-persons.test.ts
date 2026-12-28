import { describe, expect, it } from "vitest";

import {
  MAX_PERSONS,
  validatePersons,
} from "@/server/subscription/persons/validate-persons";
import { HEMLE } from "@/server/subscription/products/hemle";
import type { InsuredRole } from "@/server/subscription/products/types";

const TODAY = new Date(Date.UTC(2026, 11, 15)); // 15 December 2026

const POLICYHOLDER = {
  role: "POLICYHOLDER",
  firstName: "Aïcha",
  lastName: "Ngono",
  birthDate: "1986-03-12",
  birthPlace: "Douala",
  phone: "6 90 12 34 56",
  idDocumentNumber: "ab123456",
};

const PARENT = {
  role: "PARENT",
  firstName: "Mariam",
  lastName: "Ngono",
  birthDate: "1958-07-04",
  birthPlace: "Douala",
};

function validate(rawPersons: unknown, requiredRoles: InsuredRole[]) {
  return validatePersons({
    rawPersons,
    requiredRoles,
    ageRules: HEMLE.ageRules,
    today: TODAY,
  });
}

describe("validatePersons", () => {
  it("accepts a complete Duo Parent form and cleans the values", () => {
    const result = validate([PARENT, POLICYHOLDER], ["POLICYHOLDER", "PARENT"]);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.persons.map((p) => p.role)).toEqual(["POLICYHOLDER", "PARENT"]);
    expect(result.persons[0]).toMatchObject({
      phone: "+237690123456",
      idDocumentNumber: "AB123456",
    });
  });

  it("ignores a phone or ID number given for another person", () => {
    const result = validate(
      [POLICYHOLDER, { ...PARENT, phone: "690000000", idDocumentNumber: "ZZ99999", taxId: "P0123456" }],
      ["POLICYHOLDER", "PARENT"],
    );

    expect(result.ok && result.persons[1]).toMatchObject({
      phone: null,
      idDocumentNumber: null,
      taxId: null,
    });
  });

  it.each([
    [undefined, null],
    ["", null],
    ["p0123 456", "P0123456"],
  ])("accepts the optional NIU %j", (taxId, saved) => {
    const result = validate([{ ...POLICYHOLDER, taxId }], ["POLICYHOLDER"]);
    expect(result.ok && result.persons[0].taxId).toBe(saved);
  });

  it("refuses an invalid NIU", () => {
    expect(validate([{ ...POLICYHOLDER, taxId: "<b>" }], ["POLICYHOLDER"])).toEqual({
      ok: false,
      errors: [{ role: "POLICYHOLDER", field: "taxId", code: "INVALID_TAX_ID" }],
    });
  });

  it("reports a missing person", () => {
    expect(validate([POLICYHOLDER], ["POLICYHOLDER", "PARENT"])).toEqual({
      ok: false,
      errors: [{ role: "PARENT", field: null, code: "MISSING_PERSON" }],
    });
  });

  it("refuses a person the formula does not cover", () => {
    const result = validate(
      [POLICYHOLDER, { ...PARENT, role: "SPOUSE" }],
      ["POLICYHOLDER"],
    );

    expect(result).toEqual({
      ok: false,
      errors: [{ role: "SPOUSE", field: null, code: "UNEXPECTED_PERSON" }],
    });
  });

  it("refuses the same person twice", () => {
    const result = validate([POLICYHOLDER, POLICYHOLDER], ["POLICYHOLDER"]);

    expect(result).toEqual({
      ok: false,
      errors: [{ role: "POLICYHOLDER", field: null, code: "DUPLICATE_PERSON" }],
    });
  });

  it.each([
    ["policyholder aged 65", "POLICYHOLDER", "1961-12-14"],
    ["policyholder aged 16", "POLICYHOLDER", "2009-12-16"],
    ["parent aged 71", "PARENT", "1955-12-14"],
  ])("refuses a %s", (_label, role, birthDate) => {
    const persons =
      role === "POLICYHOLDER"
        ? [{ ...POLICYHOLDER, birthDate }, PARENT]
        : [POLICYHOLDER, { ...PARENT, birthDate }];

    expect(validate(persons, ["POLICYHOLDER", "PARENT"])).toEqual({
      ok: false,
      errors: [{ role, field: "birthDate", code: "AGE_OUT_OF_RANGE" }],
    });
  });

  it("accepts the age limits themselves (64 and 70)", () => {
    const result = validate(
      [
        { ...POLICYHOLDER, birthDate: "1962-12-15" },
        { ...PARENT, birthDate: "1956-12-15" },
      ],
      ["POLICYHOLDER", "PARENT"],
    );

    expect(result.ok).toBe(true);
  });

  it("collects every error of the form at once", () => {
    const result = validate(
      [{ ...POLICYHOLDER, firstName: "<b>", birthPlace: " ", phone: "12", idDocumentNumber: "" }],
      ["POLICYHOLDER"],
    );

    expect(result.ok ? [] : result.errors.map((e) => e.field)).toEqual([
      "firstName",
      "birthPlace",
      "phone",
      "idDocumentNumber",
    ]);
  });

  it.each([
    ["not a list", { persons: [] }],
    ["too many persons", Array.from({ length: MAX_PERSONS + 1 }, () => POLICYHOLDER)],
  ])("refuses a form that is %s", (_label, rawPersons) => {
    expect(validate(rawPersons, ["POLICYHOLDER"])).toEqual({
      ok: false,
      errors: [{ role: null, field: null, code: "INVALID_FORM" }],
    });
  });

  it("refuses an unknown role", () => {
    const result = validate([POLICYHOLDER, { ...PARENT, role: "BOSS" }], ["POLICYHOLDER"]);

    expect(result).toEqual({
      ok: false,
      errors: [{ role: null, field: null, code: "UNEXPECTED_PERSON" }],
    });
  });
});