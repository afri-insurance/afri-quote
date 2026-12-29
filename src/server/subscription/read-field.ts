/**
 * Reads one field of a value received from the browser, or undefined.
 * Only reads fields really sent: never inherited ones such as
 * `constructor` or `__proto__`.
 */
export function readField(raw: unknown, field: string): unknown {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return undefined;
  }
  return Object.hasOwn(raw, field)
    ? (raw as Record<string, unknown>)[field]
    : undefined;
}