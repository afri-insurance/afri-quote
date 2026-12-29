import { readField } from "../read-field";
import {
  INSURED_ROLES,
  type InsuredRole,
  type ProductConfig,
} from "../products/types";
import {
  ageOn,
  cleanAddress,
  cleanCameroonMobile,
  cleanIdDocumentNumber,
  cleanName,
  cleanText,
  parseBirthDate,
} from "./field-rules";

/** Most persons accepted in one form (protects the server). */
export const MAX_PERSONS = 10;

/** A person checked and cleaned, ready to be saved. */
export interface CleanPerson {
  role: InsuredRole;
  firstName: string;
  lastName: string;
  birthDate: Date;
  birthPlace: string;
  /** Policyholder only, otherwise null. */
  phone: string | null;
  /** Policyholder only, otherwise null. */
  idDocumentNumber: string | null;
  /** NIU. Policyholder only, and optional. */
  taxId: string | null;
  /** Policyholder only, otherwise null. */
  address: string | null;
  /** Policyholder only, otherwise null. */
  occupation: string | null;
}

export type PersonField =
  | "firstName"
  | "lastName"
  | "birthDate"
  | "birthPlace"
  | "phone"
  | "idDocumentNumber"
  | "taxId"
  | "address"
  | "occupation";

export type PersonErrorCode =
  | "INVALID_FORM"
  | "MISSING_PERSON"
  | "UNEXPECTED_PERSON"
  | "DUPLICATE_PERSON"
  | "INVALID_NAME"
  | "INVALID_BIRTH_DATE"
  | "INVALID_BIRTH_PLACE"
  | "AGE_OUT_OF_RANGE"
  | "INVALID_PHONE"
  | "INVALID_ID_DOCUMENT"
  | "INVALID_TAX_ID"
  | "INVALID_ADDRESS"
  | "INVALID_OCCUPATION";

/** One problem, tied to a person (role) and a field when it applies. */
export interface PersonError {
  role: InsuredRole | null;
  field: PersonField | null;
  code: PersonErrorCode;
}

export type ValidatePersonsResult =
  | { ok: true; persons: CleanPerson[] }
  | { ok: false; errors: PersonError[] };

function isInsuredRole(value: unknown): value is InsuredRole {
  return (
    typeof value === "string" &&
    (INSURED_ROLES as readonly string[]).includes(value)
  );
}

/** Checks the fields of one person whose role is already known. */
function checkPerson(
  raw: unknown,
  role: InsuredRole,
  ageRules: ProductConfig["ageRules"],
  today: Date,
): { person: CleanPerson | null; errors: PersonError[] } {
  const errors: PersonError[] = [];

  const firstName = cleanName(readField(raw, "firstName"));
  if (firstName === null) {
    errors.push({ role, field: "firstName", code: "INVALID_NAME" });
  }
  const lastName = cleanName(readField(raw, "lastName"));
  if (lastName === null) {
    errors.push({ role, field: "lastName", code: "INVALID_NAME" });
  }

  const birthDate = parseBirthDate(readField(raw, "birthDate"), today);
  const ageRange = ageRules[role];
  if (birthDate === null) {
    errors.push({ role, field: "birthDate", code: "INVALID_BIRTH_DATE" });
  } else {
    const age = ageOn(birthDate, today);
    if (!ageRange || age < ageRange.min || age > ageRange.max) {
      errors.push({ role, field: "birthDate", code: "AGE_OUT_OF_RANGE" });
    }
  }

  const birthPlace = cleanText(readField(raw, "birthPlace"));
  if (birthPlace === null) {
    errors.push({ role, field: "birthPlace", code: "INVALID_BIRTH_PLACE" });
  }

  // Contact details and ID numbers: policyholder only; ignored for anyone else.
  let phone: string | null = null;
  let idDocumentNumber: string | null = null;
  let taxId: string | null = null;
  let address: string | null = null;
  let occupation: string | null = null;
  if (role === "POLICYHOLDER") {
    phone = cleanCameroonMobile(readField(raw, "phone"));
    if (phone === null) {
      errors.push({ role, field: "phone", code: "INVALID_PHONE" });
    }
    idDocumentNumber = cleanIdDocumentNumber(readField(raw, "idDocumentNumber"));
    if (idDocumentNumber === null) {
      errors.push({ role, field: "idDocumentNumber", code: "INVALID_ID_DOCUMENT" });
    }
    const rawTaxId = readField(raw, "taxId");
    if (rawTaxId !== undefined && rawTaxId !== "") {
      taxId = cleanIdDocumentNumber(rawTaxId);
      if (taxId === null) {
        errors.push({ role, field: "taxId", code: "INVALID_TAX_ID" });
      }
    }
    address = cleanAddress(readField(raw, "address"));
    if (address === null) {
      errors.push({ role, field: "address", code: "INVALID_ADDRESS" });
    }
    occupation = cleanText(readField(raw, "occupation"));
    if (occupation === null) {
      errors.push({ role, field: "occupation", code: "INVALID_OCCUPATION" });
    }
  }

  if (errors.length > 0 || !firstName || !lastName || !birthDate || !birthPlace) {
    return { person: null, errors };
  }
  return {
    person: {
      role,
      firstName,
      lastName,
      birthDate,
      birthPlace,
      phone,
      idDocumentNumber,
      taxId,
      address,
      occupation,
    },
    errors,
  };
}

/**
 * Checks the whole "insured persons" form received from the browser.
 * Collects every error at once, so the form can show them all.
 */
export function validatePersons(input: {
  rawPersons: unknown;
  requiredRoles: readonly InsuredRole[];
  ageRules: ProductConfig["ageRules"];
  today: Date;
}): ValidatePersonsResult {
  const { rawPersons, requiredRoles, ageRules, today } = input;

  if (!Array.isArray(rawPersons) || rawPersons.length > MAX_PERSONS) {
    return {
      ok: false,
      errors: [{ role: null, field: null, code: "INVALID_FORM" }],
    };
  }

  const errors: PersonError[] = [];
  const seenRoles = new Set<InsuredRole>();
  const persons: CleanPerson[] = [];

  for (const raw of rawPersons) {
    const role = readField(raw, "role");
    if (!isInsuredRole(role) || !requiredRoles.includes(role)) {
      const knownRole = isInsuredRole(role) ? role : null;
      errors.push({ role: knownRole, field: null, code: "UNEXPECTED_PERSON" });
      continue;
    }
    if (seenRoles.has(role)) {
      errors.push({ role, field: null, code: "DUPLICATE_PERSON" });
      continue;
    }
    seenRoles.add(role);

    const checked = checkPerson(raw, role, ageRules, today);
    errors.push(...checked.errors);
    if (checked.person) {
      persons.push(checked.person);
    }
  }

  for (const role of requiredRoles) {
    if (!seenRoles.has(role)) {
      errors.push({ role, field: null, code: "MISSING_PERSON" });
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  // Same order as the required roles: policyholder first.
  persons.sort(
    (a, b) => requiredRoles.indexOf(a.role) - requiredRoles.indexOf(b.role),
  );
  return { ok: true, persons };
}