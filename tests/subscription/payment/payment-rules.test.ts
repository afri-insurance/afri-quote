import { describe, expect, it } from "vitest";

import {
  classifyProviderStatus,
  decidePaymentOutcome,
  isPaymentChannel,
  PAYMENT_REVIEW_AFTER_MS,
} from "@/server/subscription/payment/payment-rules";

const CREATED = new Date("2026-12-21T10:00:00Z");
const SOON = new Date(CREATED.getTime() + 60_000);

function decide(overrides: Partial<Parameters<typeof decidePaymentOutcome>[0]> = {}) {
  return decidePaymentOutcome({
    providerStatus: "SUCCESS",
    providerAmount: 4500,
    providerReference: "pay-1",
    paymentId: "pay-1",
    expectedAmount: 4500,
    createdAt: CREATED,
    now: SOON,
    ...overrides,
  });
}

describe("isPaymentChannel", () => {
  it.each(["om", "momo"])("accepts %s", (channel) => {
    expect(isPaymentChannel(channel)).toBe(true);
  });

  it.each(["OM", "card", "", undefined, 1])("refuses %o", (channel) => {
    expect(isPaymentChannel(channel)).toBe(false);
  });
});

describe("classifyProviderStatus", () => {
  it.each(["SUCCESS", "DEBITED"])("reads %s as a success", (status) => {
    expect(classifyProviderStatus(status)).toBe("SUCCESS");
  });

  it.each(["ERRORED", "REVERSED", "ERROREDREFUNDED"])("reads %s as failed", (status) => {
    expect(classifyProviderStatus(status)).toBe("FAILED");
  });

  it.each(["PENDING", "INPROCESS", "UNDERINVESTIGATION", "success", "debited", "", null, 42])(
    "keeps %o as pending, never as a success",
    (status) => {
      expect(classifyProviderStatus(status)).toBe("PENDING");
    },
  );
});

describe("decidePaymentOutcome", () => {
  it("marks as paid a success for our reference and the right amount", () => {
    expect(decide()).toEqual({ outcome: "PAID" });
  });

  it("applies the same checks to DEBITED as to SUCCESS", () => {
    expect(decide({ providerStatus: "DEBITED" })).toEqual({ outcome: "PAID" });
    expect(decide({ providerStatus: "DEBITED", providerAmount: 100 })).toEqual({
      outcome: "REVIEW",
      reason: "AMOUNT_MISMATCH",
    });
    expect(decide({ providerStatus: "DEBITED", providerReference: "pay-2" })).toEqual({
      outcome: "REVIEW",
      reason: "REFERENCE_MISMATCH",
    });
  });

  it("accepts an amount given as text, or with fees on top", () => {
    expect(decide({ providerAmount: "4500" })).toEqual({ outcome: "PAID" });
    expect(decide({ providerAmount: 4600 })).toEqual({ outcome: "PAID" });
  });

  it.each([3000, "abc", null])(
    "sends to a person a success with a wrong amount (%o)",
    (providerAmount) => {
      expect(decide({ providerAmount })).toEqual({
        outcome: "REVIEW",
        reason: "AMOUNT_MISMATCH",
      });
    },
  );

  it("sends to a person a success for another reference", () => {
    expect(decide({ providerReference: "pay-2" })).toEqual({
      outcome: "REVIEW",
      reason: "REFERENCE_MISMATCH",
    });
  });

  it("marks a refused payment as failed", () => {
    expect(decide({ providerStatus: "ERRORED" })).toEqual({ outcome: "FAILED" });
  });

  it("keeps waiting while the customer has not confirmed", () => {
    expect(decide({ providerStatus: "PENDING" })).toEqual({ outcome: "PENDING" });
  });

  it("sends to a person a payment pending for too long", () => {
    const late = new Date(CREATED.getTime() + PAYMENT_REVIEW_AFTER_MS);
    expect(decide({ providerStatus: "PENDING", now: late })).toEqual({
      outcome: "REVIEW",
      reason: "TOO_LONG",
    });
  });
});