import { describe, expect, it } from "vitest";

import {
  ForbiddenTransitionError,
  SUBSCRIPTION_STATUSES,
  assertTransition,
  canTransition,
  isValidStatus,
  statusCodeOf,
  statusIdOf,
} from "@/server/subscription/statuses";

describe("subscription state machine", () => {
  it("allows the normal flow, step by step", () => {
    expect(canTransition("DRAFT", "DETAILS_COMPLETED")).toBe(true);
    expect(canTransition("DETAILS_COMPLETED", "SIGNED")).toBe(true);
    expect(canTransition("SIGNED", "PAYMENT_PENDING")).toBe(true);
    expect(canTransition("PAYMENT_PENDING", "PAID")).toBe(true);
    expect(canTransition("PAID", "CONTRACT_ISSUED")).toBe(true);
  });

  it("forbids issuing a contract without payment", () => {
    expect(canTransition("SIGNED", "CONTRACT_ISSUED")).toBe(false);
    expect(canTransition("PAYMENT_PENDING", "CONTRACT_ISSUED")).toBe(false);
    expect(canTransition("DRAFT", "PAID")).toBe(false);
  });

  it("forbids paying before signing", () => {
    expect(canTransition("DETAILS_COMPLETED", "PAYMENT_PENDING")).toBe(false);
  });

  it("allows a retry after a failed payment", () => {
    expect(canTransition("PAYMENT_PENDING", "SIGNED")).toBe(true);
  });

  it("allows no change after the contract is issued or cancelled", () => {
    for (const status of SUBSCRIPTION_STATUSES) {
      expect(canTransition("CONTRACT_ISSUED", status)).toBe(false);
      expect(canTransition("CANCELLED", status)).toBe(false);
    }
  });

  it("throws on a forbidden transition", () => {
    expect(() => assertTransition("DRAFT", "CONTRACT_ISSUED")).toThrow(
      ForbiddenTransitionError,
    );
    expect(assertTransition("DRAFT", "DETAILS_COMPLETED")).toBe(
      "DETAILS_COMPLETED",
    );
  });

  it("only recognises existing statuses", () => {
    expect(isValidStatus("PAID")).toBe(true);
    expect(isValidStatus("paid")).toBe(false);
    expect(isValidStatus("MADE_UP_STATUS")).toBe(false);
    expect(isValidStatus(42)).toBe(false);
    expect(isValidStatus(undefined)).toBe(false);
  });
});

describe("status ids", () => {
  it("gives each status its database id", () => {
    expect(statusIdOf("DRAFT")).toBe(1);
    expect(statusIdOf("PAID")).toBe(5);
    expect(statusIdOf("CANCELLED")).toBe(7);
  });

  it("finds the status back from its id", () => {
    for (const status of SUBSCRIPTION_STATUSES) {
      expect(statusCodeOf(statusIdOf(status))).toBe(status);
    }
  });

  it("throws on an unknown id", () => {
    expect(() => statusCodeOf(0)).toThrow();
    expect(() => statusCodeOf(8)).toThrow();
    expect(() => statusCodeOf(1.5)).toThrow();
  });
});