/**
 * Checks and cleans each field a customer types about an insured person.
 * Every function returns the cleaned value, or null if the value is invalid.
 * Pure functions: no database, no network call.
 */

export const NAME_MAX_LENGTH = 100;
export const TEXT_MAX_LENGTH = 100;
export const ADDRESS_MAX_LENGTH = 200;

/** Letters (accents included), then letters, spaces, hyphens or apostrophes. */
const NAME_PATTERN = /^\p{L}[\p{L}\p{M} '’-]*$/u;

/** First name or last name: trimmed, inner spaces reduced to one. */
export function cleanName(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length === 0 || name.length > NAME_MAX_LENGTH) {
    return null;
  }
  return NAME_PATTERN.test(name) ? name : null;
}

/** Starts with a letter, then also accepts digits and usual punctuation. */
const TEXT_PATTERN = /^\p{L}[\p{L}\p{M}\d '’.,()/-]*$/u;

/** Short free text, e.g. a birth place ("Yaoundé 1er") or a relationship. */
export function cleanText(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const text = value.trim().replace(/\s+/g, " ");
  return text.length <= TEXT_MAX_LENGTH && TEXT_PATTERN.test(text) ? text : null;
}

/** May start with a number, but a number alone is not an address. */
const ADDRESS_PATTERN = /^(?=.*\p{L})[\p{L}\d][\p{L}\p{M}\d '’.,:;()/&°#-]*$/u;

/** Postal address on one line, e.g. "B.P. 1234, Akwa, Douala". */
export function cleanAddress(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const address = value.trim().replace(/\s+/g, " ");
  return address.length <= ADDRESS_MAX_LENGTH && ADDRESS_PATTERN.test(address)
    ? address
    : null;
}

/**
 * Birth date written "YYYY-MM-DD" (the format of a date field in the browser).
 * Returns the date at midnight UTC, or null if it does not exist
 * (e.g. 2023-02-30) or is after `today`.
 */
export function parseBirthDate(value: unknown, today: Date): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const exists =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  if (!exists || date.getTime() > today.getTime()) {
    return null;
  }
  return date;
}

/** Age in completed years on `today` (the birthday counts on its day). */
export function ageOn(birthDate: Date, today: Date): number {
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear();
  const birthdayNotReached =
    today.getUTCMonth() < birthDate.getUTCMonth() ||
    (today.getUTCMonth() === birthDate.getUTCMonth() &&
      today.getUTCDate() < birthDate.getUTCDate());
  if (birthdayNotReached) {
    age -= 1;
  }
  return age;
}

/**
 * Cameroon mobile number (it receives the SMS signature code).
 * Accepts "6XXXXXXXX", "2376XXXXXXXX" or "+2376XXXXXXXX", with spaces,
 * dots or hyphens. Returns it as "+2376XXXXXXXX".
 */
export function cleanCameroonMobile(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const digits = value.replace(/[\s.-]/g, "");
  const match = /^(?:\+?237)?(6\d{8})$/.exec(digits);
  return match ? `+237${match[1]}` : null;
}

/**
 * ID card, passport or taxpayer number (NIU): letters and digits, 5 to 50 characters,
 * hyphens allowed. Returned in capitals, without spaces.
 */
export function cleanIdDocumentNumber(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const number = value.replace(/\s/g, "").toUpperCase();
  return /^[A-Z0-9-]{5,50}$/.test(number) ? number : null;
}