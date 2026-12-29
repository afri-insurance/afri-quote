import { describe, expect, it } from "vitest";

import { checkSendLimit } from "@/server/subscription/signature/send-limit";

const NOW = new Date("2026-12-20T10:00:00Z");
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);

describe("checkSendLimit", () => {
  it("allows the first code", () => {
    expect(checkSendLimit([], NOW)).toEqual({ ok: true });
  });

  it("asks to wait 1 minute after the last code", () => {
    expect(checkSendLimit([new Date(NOW.getTime() - 15_000)], NOW)).toEqual({
      ok: false,
      retryAfterSeconds: 45,
    });
  });

  it("allows a new code after 1 minute", () => {
    expect(checkSendLimit([minutesAgo(1)], NOW)).toEqual({ ok: true });
  });

  it("allows at most 3 codes in 15 minutes", () => {
    expect(checkSendLimit([minutesAgo(10), minutesAgo(6), minutesAgo(2)], NOW)).toEqual({
      ok: false,
      retryAfterSeconds: 5 * 60,
    });
  });

  it("forgets codes older than 15 minutes", () => {
    expect(checkSendLimit([minutesAgo(40), minutesAgo(30), minutesAgo(20)], NOW)).toEqual({
      ok: true,
    });
  });
});