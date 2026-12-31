import { describe, expect, it } from "vitest";

import {
  ageHint,
  fieldsForRole,
  personErrorMessage,
  roleTitle,
} from "@/lib/subscription/person-form-text";
import type { PersonErrorCode } from "@/server/subscription/persons/validate-persons";
import { INSURED_ROLES } from "@/server/subscription/products/types";

const ALL_CODES: PersonErrorCode[] = [
  "INVALID_FORM",
  "MISSING_PERSON",
  "UNEXPECTED_PERSON",
  "DUPLICATE_PERSON",
  "INVALID_NAME",
  "INVALID_BIRTH_DATE",
  "INVALID_BIRTH_PLACE",
  "AGE_OUT_OF_RANGE",
  "INVALID_PHONE",
  "INVALID_ID_DOCUMENT",
  "INVALID_TAX_ID",
  "INVALID_ADDRESS",
  "INVALID_OCCUPATION",
];

describe("person form texts", () => {
  it("has a title for every role", () => {
    for (const role of INSURED_ROLES) {
      expect(roleTitle(role).length).toBeGreaterThan(0);
    }
    expect(roleTitle("CHILD", "CHILD")).toBe("Enfant bénéficiaire");
  });

  it("has a customer message for every error code", () => {
    for (const code of ALL_CODES) {
      expect(personErrorMessage(code).length).toBeGreaterThan(0);
    }
  });

  it("writes the age hint from the product rules", () => {
    expect(ageHint({ min: 18, max: 65 })).toBe("Entre 18 et 65 ans");
    expect(ageHint({ min: 0, max: 20 })).toBe("Moins de 21 ans");
    expect(ageHint({ min: 35, max: 35 })).toContain("35 ans, comme dans votre devis");
    expect(ageHint(undefined)).toBeNull();
  });

  it("says which ages are accepted when the age is refused", () => {
    expect(personErrorMessage("AGE_OUT_OF_RANGE", "Entre 18 et 65 ans")).toBe(
      "Âge non accepté à la souscription. Entre 18 et 65 ans.",
    );
    expect(personErrorMessage("INVALID_NAME", "Entre 18 et 65 ans")).not.toContain("65");
  });

  it("asks phone and ID document from the policyholder only", () => {
    expect(fieldsForRole("POLICYHOLDER")).toContain("phone");
    expect(fieldsForRole("PARENT")).toEqual([
      "firstName",
      "lastName",
      "birthDate",
      "birthPlace",
    ]);
  });
});