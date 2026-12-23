import { describe, expect, it } from "vitest";

import { hasAcceptedAllConsents, SIGNATURE_CONSENTS } from "@/lib/subscription/signature-consents";
import {
  formatWaitTime,
  signatureCodeErrorMessage,
  signatureErrorMessage,
} from "@/lib/subscription/signature-text";

describe("hasAcceptedAllConsents", () => {
  const all = SIGNATURE_CONSENTS.map((consent) => consent.id);

  it("accepts every consent, in any order", () => {
    expect(hasAcceptedAllConsents([...all].reverse())).toBe(true);
  });

  it.each([
    ["nothing", undefined],
    ["an empty list", []],
    ["a missing consent", all.slice(1)],
    ["an unknown consent", [...all.slice(1), "OTHER"]],
    ["a repeated consent", [all[0], all[0], all[1]]],
  ])("refuses %s", (_label, accepted) => {
    expect(hasAcceptedAllConsents(accepted)).toBe(false);
  });
});

describe("signatureCodeErrorMessage", () => {
  it("tells how long to wait", () => {
    expect(
      signatureCodeErrorMessage({ ok: false, error: "TOO_MANY_REQUESTS", retryAfterSeconds: 40 }),
    ).toContain("40 secondes");
  });

  it("gives a generic message for unexpected errors", () => {
    expect(signatureCodeErrorMessage({ ok: false, error: "NOT_FOUND" })).toContain(
      "Une erreur est survenue",
    );
  });
});

describe("formatWaitTime", () => {
  it.each([
    [1, "1 seconde"],
    [40, "40 secondes"],
    [60, "1 minute"],
    [61, "2 minutes"],
    [660, "11 minutes"],
  ])("writes %i seconds as %s", (seconds, expected) => {
    expect(formatWaitTime(seconds)).toBe(expected);
  });
});

describe("signatureErrorMessage", () => {
  it.each([
    [3, "Il vous reste 3 essais."],
    [1, "Il vous reste 1 essai."],
    [0, "Merci de demander un nouveau code."],
  ])("tells the attempts left (%i)", (attemptsLeft, expected) => {
    expect(
      signatureErrorMessage({ ok: false, error: "WRONG_CODE", attemptsLeft }),
    ).toContain(expected);
  });

  it("explains an expired code", () => {
    expect(signatureErrorMessage({ ok: false, error: "EXPIRED" })).toContain("expiré");
  });
});