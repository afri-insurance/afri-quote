import { describe, expect, it } from "vitest";

import {
  checkSignatureCode,
  generateSignatureCode,
  hashSignatureCode,
  SIGNATURE_CODE_MAX_ATTEMPTS,
  type SignatureChallengeState,
} from "@/server/subscription/signature/signature-code";

const SECRET = "test-secret-0123456789abcdef0123456789";
const NOW = new Date("2026-12-20T10:00:00Z");

function challenge(overrides: Partial<SignatureChallengeState> = {}): SignatureChallengeState {
  return {
    id: "chal_1",
    codeHash: hashSignatureCode("042719", "chal_1", SECRET),
    expiresAt: new Date(NOW.getTime() + 60_000),
    attempts: 0,
    consumedAt: null,
    ...overrides,
  };
}

describe("generateSignatureCode", () => {
  it("always returns 6 digits", () => {
    for (let i = 0; i < 200; i++) {
      expect(generateSignatureCode()).toMatch(/^\d{6}$/);
    }
  });
});

describe("hashSignatureCode", () => {
  it("never contains the code and depends on the challenge and the secret", () => {
    const hash = hashSignatureCode("042719", "chal_1", SECRET);
    expect(hash).not.toContain("042719");
    expect(hash).toBe(hashSignatureCode("042719", "chal_1", SECRET));
    expect(hash).not.toBe(hashSignatureCode("042719", "chal_2", SECRET));
    expect(hash).not.toBe(hashSignatureCode("042719", "chal_1", `${SECRET}x`));
  });
});

describe("checkSignatureCode", () => {
  it("accepts the right code", () => {
    expect(checkSignatureCode(challenge(), "042719", NOW, SECRET)).toEqual({ ok: true });
  });

  it("refuses a wrong code and counts the attempts left", () => {
    expect(checkSignatureCode(challenge({ attempts: 1 }), "000000", NOW, SECRET)).toEqual({
      ok: false,
      error: "WRONG_CODE",
      attemptsLeft: SIGNATURE_CODE_MAX_ATTEMPTS - 2,
    });
  });

  it("refuses an expired code, even if it is right", () => {
    const expired = challenge({ expiresAt: NOW });
    expect(checkSignatureCode(expired, "042719", NOW, SECRET)).toEqual({ ok: false, error: "EXPIRED" });
  });

  it("refuses a locked code, even if it is right", () => {
    const locked = challenge({ attempts: SIGNATURE_CODE_MAX_ATTEMPTS });
    expect(checkSignatureCode(locked, "042719", NOW, SECRET)).toEqual({ ok: false, error: "LOCKED" });
  });

  it("refuses a code already used", () => {
    const used = challenge({ consumedAt: NOW });
    expect(checkSignatureCode(used, "042719", NOW, SECRET)).toEqual({ ok: false, error: "USED" });
  });

  it.each([undefined, 42719, "42719", "0427190", "04 719", "abcdef"])(
    "refuses the badly formed input %o without using an attempt",
    (input) => {
      expect(checkSignatureCode(challenge(), input, NOW, SECRET)).toEqual({
        ok: false,
        error: "INVALID_FORMAT",
      });
    },
  );
});