import { describe, expect, it } from "vitest";

import {
  ageOn,
  cleanCameroonMobile,
  cleanIdDocumentNumber,
  cleanName,
  parseBirthDate,
} from "@/server/subscription/persons/field-rules";

const TODAY = new Date(Date.UTC(2026, 11, 15)); // 15 December 2026

describe("cleanName", () => {
  it.each([
    ["Aïcha", "Aïcha"],
    ["  Jean   Paul ", "Jean Paul"],
    ["Ngo-Bassa", "Ngo-Bassa"],
    ["N'Diaye", "N'Diaye"],
  ])("accepts %s", (value, expected) => {
    expect(cleanName(value)).toBe(expected);
  });

  it.each(["", "   ", "Aïcha2", "<script>", "-Jean", "x".repeat(101), 42, null])(
    "rejects %s",
    (value) => {
      expect(cleanName(value)).toBeNull();
    },
  );
});

describe("parseBirthDate", () => {
  it("reads a valid date", () => {
    expect(parseBirthDate("1986-03-12", TODAY)?.toISOString()).toBe(
      "1986-03-12T00:00:00.000Z",
    );
  });

  it.each(["2023-02-30", "1986-13-01", "12/03/1986", "2027-01-01", "", 19860312])(
    "rejects %s",
    (value) => {
      expect(parseBirthDate(value, TODAY)).toBeNull();
    },
  );
});

describe("ageOn", () => {
  it("counts completed years", () => {
    expect(ageOn(new Date(Date.UTC(1986, 2, 12)), TODAY)).toBe(40);
  });

  it("does not count a birthday that has not come yet", () => {
    expect(ageOn(new Date(Date.UTC(1962, 11, 16)), TODAY)).toBe(63);
  });

  it("counts the birthday on its day", () => {
    expect(ageOn(new Date(Date.UTC(1962, 11, 15)), TODAY)).toBe(64);
  });
});

describe("cleanCameroonMobile", () => {
  it.each([
    ["690123456", "+237690123456"],
    ["6 90 12 34 56", "+237690123456"],
    ["+237 690-12-34-56", "+237690123456"],
    ["237690123456", "+237690123456"],
  ])("accepts %s", (value, expected) => {
    expect(cleanCameroonMobile(value)).toBe(expected);
  });

  it.each(["233456789", "69012345", "6901234567", "+33612345678", "abc", 690123456])(
    "rejects %s",
    (value) => {
      expect(cleanCameroonMobile(value)).toBeNull();
    },
  );
});

describe("cleanIdDocumentNumber", () => {
  it("accepts letters and digits and returns capitals", () => {
    expect(cleanIdDocumentNumber(" ab 12345 ")).toBe("AB12345");
  });

  it.each(["1234", "AB/1234", "x".repeat(51), "", 12345])("rejects %s", (value) => {
    expect(cleanIdDocumentNumber(value)).toBeNull();
  });
});