/** Name of the trap: a field that people cannot see, but that robots fill in. */
export const TRAP_FIELD = "website";
const ELAPSED_FIELD = "elapsedMs";

/** Nobody can fill in the two steps of the form faster than this. */
export const MIN_FILL_TIME_MS = 3_000;

export interface BotCheck {
  trap: string;
  /**
   * Time since the form was shown. A duration and not a date: the clock of a
   * phone can be wrong, and a real declaration would then be ignored.
   */
  elapsedMs: number;
}

export function appendBotCheck(data: FormData, { trap, elapsedMs }: BotCheck): void {
  data.append(TRAP_FIELD, trap);
  data.append(ELAPSED_FIELD, String(Math.round(elapsedMs)));
}

/** "MISSING": the request does not come from our form, or from an old version of it. */
export type BotCheckResult = "OK" | "TRAP_FILLED" | "TOO_FAST" | "MISSING";

export function readBotCheck(data: FormData): BotCheckResult {
  if (data.getAll(TRAP_FIELD).some((value) => value !== "")) return "TRAP_FILLED";
  const elapsed = data.get(ELAPSED_FIELD);
  if (typeof elapsed !== "string" || !/^-?\d+$/.test(elapsed)) return "MISSING";
  return Number(elapsed) < MIN_FILL_TIME_MS ? "TOO_FAST" : "OK";
}
