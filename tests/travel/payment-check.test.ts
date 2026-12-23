import { describe, expect, it } from "vitest";

import { checkTravelPayment } from "@/server/travel/payment-check";

const CREATED = new Date("2026-12-22T10:00:00Z");
const SOON = new Date("2026-12-22T10:01:00Z");
const LATE = new Date("2026-12-22T10:30:00Z");

const WITH_PTN = { id: "123456", ptn: "PTN-1", amount: 8805, createdAt: CREATED };
const WITHOUT_PTN = { ...WITH_PTN, ptn: null };
const PAID = {
  ptn: "PTN-1",
  trid: "123456",
  status: "SUCCESS",
  timestamp: "2026-12-22T10:00:30Z",
  priceLocalCur: 8805,
};

describe("checkTravelPayment", () => {
  it.each(["SUCCESS", "DEBITED"])("accepts %s as paid", (status) => {
    expect(checkTravelPayment(WITH_PTN, [{ ...PAID, status }], SOON)).toEqual({
      outcome: "PAID",
      ptn: "PTN-1",
      providerStatus: status,
    });
  });

  it("ignores the transaction of another customer", () => {
    const other = { ...PAID, ptn: "PTN-2" };
    expect(checkTravelPayment(WITH_PTN, [other], SOON)).toEqual({
      outcome: "PENDING",
      errorCode: null,
    });
  });

  it("reports a failed payment with its error code", () => {
    const failed = { ...PAID, status: "ERRORED", errorCode: 703202 };
    expect(checkTravelPayment(WITH_PTN, [failed], SOON)).toMatchObject({
      outcome: "FAILED",
      errorCode: 703202,
    });
  });

  it("keeps waiting for an unknown status or no answer", () => {
    const unknown = { ...PAID, status: "SOMETHING_NEW" };
    expect(checkTravelPayment(WITH_PTN, [unknown], SOON)).toEqual({
      outcome: "PENDING",
      errorCode: null,
    });
    expect(checkTravelPayment(WITH_PTN, null, SOON)).toEqual({
      outcome: "PENDING",
      errorCode: null,
    });
  });

  it("reports why a payment is not accepted yet, without deciding it failed", () => {
    const refused = { ...PAID, status: "PENDING", errorCode: 703108 };
    expect(checkTravelPayment(WITH_PTN, [refused], SOON)).toEqual({
      outcome: "PENDING",
      errorCode: 703108,
    });
    expect(checkTravelPayment(WITH_PTN, [{ ...refused, errorCode: 0 }], SOON)).toEqual({
      outcome: "PENDING",
      errorCode: null,
    });
  });

  it("asks a person after 30 minutes without a final answer", () => {
    expect(checkTravelPayment(WITH_PTN, null, LATE)).toEqual({
      outcome: "REVIEW",
      reason: "TOO_LONG",
    });
  });

  it("accepts a payment that is confirmed late", () => {
    expect(checkTravelPayment(WITH_PTN, [PAID], LATE)).toMatchObject({ outcome: "PAID" });
  });

  describe("when Smobilpay never gave us its reference", () => {
    it("finds the payment with our number", () => {
      expect(checkTravelPayment(WITHOUT_PTN, [PAID], SOON)).toMatchObject({
        outcome: "PAID",
        ptn: "PTN-1",
      });
    });

    it("ignores an old payment that had the same 6-digit number", () => {
      const old = { ...PAID, timestamp: "2026-10-01T10:00:00Z" };
      expect(checkTravelPayment(WITHOUT_PTN, [old], SOON)).toEqual({
      outcome: "PENDING",
      errorCode: null,
    });
    });

    it("asks a person when the amount is too low or unreadable", () => {
      for (const priceLocalCur of [100, undefined]) {
        expect(
          checkTravelPayment(WITHOUT_PTN, [{ ...PAID, priceLocalCur }], SOON),
        ).toEqual({ outcome: "REVIEW", reason: "AMOUNT_MISMATCH" });
      }
    });

    it("asks a person when two payments have our number", () => {
      const second = { ...PAID, ptn: "PTN-2" };
      expect(checkTravelPayment(WITHOUT_PTN, [PAID, second], SOON)).toEqual({
        outcome: "REVIEW",
        reason: "REFERENCE_MISMATCH",
      });
    });
  });
});
