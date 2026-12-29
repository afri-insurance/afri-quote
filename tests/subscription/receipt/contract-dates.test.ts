import { describe, expect, it } from "vitest";

import { contractDates } from "@/server/subscription/receipt/contract-dates";

describe("contractDates", () => {
  it.each([
    ["a usual day", "2027-01-15T10:00:00Z", "15/01/2027", "15/04/2027"],
    ["the day in Cameroon, not in UTC", "2026-12-24T23:30:00Z", "25/12/2026", "25/03/2027"],
    ["a shorter month", "2026-11-30T10:00:00Z", "30/11/2026", "28/02/2027"],
    ["a leap year", "2027-11-30T10:00:00Z", "30/11/2027", "29/02/2028"],
  ])("starts on the payment and adds 3 months: %s", (_label, paidAt, start, end) => {
    expect(contractDates(new Date(paidAt), 3)).toEqual({
      effectiveDate: start,
      waitingPeriodEnd: end,
    });
  });
});
