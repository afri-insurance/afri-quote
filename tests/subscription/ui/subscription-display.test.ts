import { describe, expect, it } from "vitest";

import { formatBirthDate } from "@/lib/subscription/subscription-display";
import { SIGNATURE_CONSENTS } from "@/lib/subscription/signature-consents";

describe("formatBirthDate", () => {
  it("writes the date day first", () => {
    expect(formatBirthDate("1990-05-12")).toBe("12/05/1990");
  });

  it.each(["", "12/05/1990", "1990-5-12"])("leaves %o unchanged", (value) => {
    expect(formatBirthDate(value)).toBe(value);
  });
});

describe("SIGNATURE_CONSENTS", () => {
  it("has unique ids and non-empty texts", () => {
    const ids = SIGNATURE_CONSENTS.map((consent) => consent.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(SIGNATURE_CONSENTS.every((consent) => consent.text.length > 0)).toBe(true);
  });
});