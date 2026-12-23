import { describe, expect, it } from "vitest";

import {
  TRAVEL_ORDER_STATUSES,
  blocksNewPayment,
  canMoveTravelOrder,
} from "@/server/travel/order-status";

describe("travel order status", () => {
  it("follows the normal path from payment to contract", () => {
    expect(canMoveTravelOrder("PAYMENT_PENDING", "PAID")).toBe(true);
    expect(canMoveTravelOrder("PAID", "ISSUING")).toBe(true);
    expect(canMoveTravelOrder("ISSUING", "CONTRACT_ISSUED")).toBe(true);
  });

  it("never creates a contract without a payment", () => {
    expect(canMoveTravelOrder("PAYMENT_PENDING", "ISSUING")).toBe(false);
    expect(canMoveTravelOrder("PAYMENT_PENDING", "CONTRACT_ISSUED")).toBe(false);
    expect(canMoveTravelOrder("PAYMENT_FAILED", "ISSUING")).toBe(false);
  });

  it("never creates a second contract", () => {
    expect(canMoveTravelOrder("ISSUING", "PAID")).toBe(false);
    for (const status of TRAVEL_ORDER_STATUSES) {
      expect(canMoveTravelOrder("CONTRACT_ISSUED", status)).toBe(false);
    }
  });

  it("asks a person to check when the contract answer is unclear", () => {
    expect(canMoveTravelOrder("ISSUING", "REVIEW")).toBe(true);
  });

  it("allows a new payment only after a failed one", () => {
    const retryable = TRAVEL_ORDER_STATUSES.filter((status) => !blocksNewPayment(status));
    expect(retryable).toEqual(["PAYMENT_FAILED"]);
  });
});