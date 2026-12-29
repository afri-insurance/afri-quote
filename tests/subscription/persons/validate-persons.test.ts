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
  address: "Rue 12, Akwa, Douala",
  occupation: "Commerçante",
};

const PARENT = {
  role: "PARENT",
  firstName: "Mariam",
  lastName: "Ngono",
  birthDate: "1964-07-04",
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
      [POLICYHOLDER, { ...PARENT, phone: "690000000", idDocumentNumber: "ZZ99999", taxId: "P0123456", address: "Akwa" }],
      ["POLICYHOLDER", "PARENT"],
    );

    expect(result.ok && result.persons[1]).toMatchObject({
      phone: null,
      idDocumentNumber: null,
      taxId: null,
      address: null,
      occupation: null,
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

  it.each(["B.P. 1234, Akwa, Douala", "12 rue n° 3", "Mélen (face à l'école)"])(
    "accepts the address %s",
    (address) => {
      const result = validate([{ ...POLICYHOLDER, address }], ["POLICYHOLDER"]);
      expect(result.ok && result.persons[0].address).toBe(address);
    },
  );

  it.each([undefined, " ", "1234", "<b>Akwa</b>", "a".repeat(201)])(
    "refuses the address %s",
    (address) => {
      expect(validate([{ ...POLICYHOLDER, address }], ["POLICYHOLDER"])).toEqual({
        ok: false,
        errors: [{ role: "POLICYHOLDER", field: "address", code: "INVALID_ADDRESS" }],
      });
    },
  );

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
    ["policyholder aged 66", "POLICYHOLDER", "1960-12-15"],
    ["policyholder aged 16", "POLICYHOLDER", "2009-12-16"],
    ["parent aged 66", "PARENT", "1960-12-15"],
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

  it("accepts the age limit itself, until the day before the 66th birthday", () => {
    const result = validate(
      [
        { ...POLICYHOLDER, birthDate: "1960-12-16" },
        { ...PARENT, birthDate: "1960-12-16" },
      ],
      ["POLICYHOLDER", "PARENT"],
    );

    expect(result.ok).toBe(true);
  });

  it("collects every error of the form at once", () => {
    const result = validate(
      [{ ...POLICYHOLDER, firstName: "<b>", birthPlace: " ", phone: "12", idDocumentNumber: "", address: "123", occupation: "" }],
      ["POLICYHOLDER"],
    );

    expect(result.ok ? [] : result.errors.map((e) => e.field)).toEqual([
      "firstName",
      "birthPlace",
      "phone",
      "idDocumentNumber",
      "address",
      "occupation",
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