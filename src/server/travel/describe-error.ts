/** A name or a code: no spaces, so never a sentence that could hold personal data. */
const SAFE_VALUE = /^[A-Za-z0-9_]{1,60}$/;
const MAX_DEPTH = 5;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

/**
 * Names and codes of an error and of its causes, for the server logs.
 * Messages are left out on purpose: they can contain customer data.
 */
export function describeError(error: unknown): string {
  const found = new Set<string>();

  const read = (value: unknown, depth: number) => {
    if (!isRecord(value) || depth > MAX_DEPTH) return;
    for (const item of [value.name, value.code, value.originalCode, value.kind]) {
      if (typeof item === "string" && SAFE_VALUE.test(item)) found.add(item);
    }
    read(value.cause, depth + 1);
    if (isRecord(value.meta)) read(value.meta.driverAdapterError, depth + 1);
  };

  read(error, 0);
  return found.size > 0 ? [...found].join(" ") : "unknown error";
}
