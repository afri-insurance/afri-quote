import { cleanAddress, cleanName, cleanText, NAME_MAX_LENGTH } from "../persons/field-rules";
import { readField } from "../read-field";

/** Most beneficiaries a customer can name (also checked by the database). */
export const MAX_BENEFICIARIES = 3;

/** A beneficiary checked and cleaned, ready to be saved. */
export interface Beneficiary {
  fullName: string;
  /** Link with the insured person, e.g. "Épouse". */
  relationship: string;
  /** Share of the death benefit, a whole number of percent. */
  sharePercent: number;
}

export type BeneficiaryField = keyof Beneficiary;

export type BeneficiaryErrorCode =
  | "INVALID_FORM"
  | "NO_BENEFICIARY"
  | "INVALID_NAME"
  | "INVALID_RELATIONSHIP"
  | "INVALID_SHARE"
  | "SHARES_NOT_100"
  | "INVALID_SCHOOL";

/** One problem, tied to a line of the form (from 0) when it applies. */
export interface BeneficiaryError {
  index: number | null;
  field: BeneficiaryField | null;
  code: BeneficiaryErrorCode;
}

export type ValidateBeneficiariesResult =
  | { ok: true; beneficiaries: Beneficiary[] }
  | { ok: false; errors: BeneficiaryError[] };

/** "50" or "50 %" -> 50. Null unless it is a whole number from 1 to 100. */
export function parseShare(value: unknown): number | null {
  const match = typeof value === "string" ? /^(\d{1,3})\s*%?$/.exec(value.trim()) : null;
  const share = match ? Number(match[1]) : 0;
  return share >= 1 && share <= 100 ? share : null;
}

export function sharesAreComplete(shares: readonly number[]): boolean {
  return shares.reduce((sum, share) => sum + share, 0) === 100;
}

/** What is saved as the link of a school that receives the benefit. */
const SCHOOL_RELATIONSHIP = "Établissement scolaire";

/**
 * School that receives the whole benefit of the child, for a product with its
 * own beneficiary (see ProductConfig.beneficiaryRole): saved as the only line.
 */
export function validateSchool(raw: unknown): ValidateBeneficiariesResult {
  const line: unknown = Array.isArray(raw) ? raw[0] : undefined;
  // Same characters as an address: a name can start with a number.
  const fullName = cleanAddress(readField(line, "fullName"));
  return fullName !== null && fullName.length <= NAME_MAX_LENGTH
    ? {
        ok: true,
        beneficiaries: [{ fullName, relationship: SCHOOL_RELATIONSHIP, sharePercent: 100 }],
      }
    : { ok: false, errors: [{ index: 0, field: "fullName", code: "INVALID_SCHOOL" }] };
}

/** A line of the form left empty. */
function isBlank(line: unknown): boolean {
  return ["fullName", "relationship", "sharePercent"].every((field) => {
    const value = readField(line, field);
    return value === undefined || (typeof value === "string" && value.trim() === "");
  });
}

/** Checks the beneficiaries (at least one) received from the browser, all errors at once. */
export function validateBeneficiaries(raw: unknown): ValidateBeneficiariesResult {
  if (!Array.isArray(raw) || raw.length > MAX_BENEFICIARIES) {
    return { ok: false, errors: [{ index: null, field: null, code: "INVALID_FORM" }] };
  }

  if (raw.every(isBlank)) {
    return { ok: false, errors: [{ index: null, field: null, code: "NO_BENEFICIARY" }] };
  }

  const errors: BeneficiaryError[] = [];
  const beneficiaries: Beneficiary[] = [];
  const shares: number[] = [];

  raw.forEach((line: unknown, index) => {
    const fullName = cleanName(readField(line, "fullName"));
    if (fullName === null) {
      errors.push({ index, field: "fullName", code: "INVALID_NAME" });
    }
    const relationship = cleanText(readField(line, "relationship"));
    if (relationship === null) {
      errors.push({ index, field: "relationship", code: "INVALID_RELATIONSHIP" });
    }
    const sharePercent = parseShare(readField(line, "sharePercent"));
    if (sharePercent === null) {
      errors.push({ index, field: "sharePercent", code: "INVALID_SHARE" });
    } else {
      shares.push(sharePercent);
    }
    if (fullName !== null && relationship !== null && sharePercent !== null) {
      beneficiaries.push({ fullName, relationship, sharePercent });
    }
  });

  // The total means nothing while a share is missing.
  if (shares.length === raw.length && !sharesAreComplete(shares)) {
    errors.push({ index: null, field: null, code: "SHARES_NOT_100" });
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, beneficiaries };
}
