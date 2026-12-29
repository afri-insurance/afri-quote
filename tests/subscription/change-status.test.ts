import { describe, expect, it } from "vitest";

import {
  MAX_REASON_LENGTH,
  changeSubscriptionStatus,
  type StatusChange,
  type SubscriptionStatusStore,
} from "@/server/subscription/change-status";
import type { SubscriptionStatus } from "@/server/subscription/statuses";

/** In-memory store used instead of the database in tests. */
function createFakeStore(
  initial: Record<string, SubscriptionStatus>,
  options: { simulateConflict?: boolean } = {},
) {
  const statuses = new Map(Object.entries(initial));
  const savedChanges: StatusChange[] = [];

  const store: SubscriptionStatusStore = {
    async findStatus(subscriptionId) {
      return statuses.get(subscriptionId) ?? null;
    },
    async saveStatusChange(change) {
      if (options.simulateConflict) {
        return false;
      }
      statuses.set(change.subscriptionId, change.to);
      savedChanges.push(change);
      return true;
    },
  };

  return { store, statuses, savedChanges };
}

describe("changeSubscriptionStatus", () => {
  it("moves to an allowed status and records the change", async () => {
    const fake = createFakeStore({ sub1: "DRAFT" });

    const result = await changeSubscriptionStatus(fake.store, {
      subscriptionId: "sub1",
      to: "DETAILS_COMPLETED",
      reason: "  Form completed  ",
    });

    expect(result).toEqual({ ok: true, status: "DETAILS_COMPLETED" });
    expect(fake.statuses.get("sub1")).toBe("DETAILS_COMPLETED");
    expect(fake.savedChanges).toEqual([
      {
        subscriptionId: "sub1",
        from: "DRAFT",
        to: "DETAILS_COMPLETED",
        reason: "Form completed",
      },
    ]);
  });

  it("refuses a forbidden transition and saves nothing", async () => {
    const fake = createFakeStore({ sub1: "DRAFT" });

    const result = await changeSubscriptionStatus(fake.store, {
      subscriptionId: "sub1",
      to: "PAID",
    });

    expect(result).toEqual({ ok: false, error: "FORBIDDEN_TRANSITION" });
    expect(fake.statuses.get("sub1")).toBe("DRAFT");
    expect(fake.savedChanges).toHaveLength(0);
  });

  it("reports an unknown subscription", async () => {
    const fake = createFakeStore({});

    const result = await changeSubscriptionStatus(fake.store, {
      subscriptionId: "missing",
      to: "CANCELLED",
    });

    expect(result).toEqual({ ok: false, error: "NOT_FOUND" });
  });

  it("reports a conflict when another request changed the status first", async () => {
    const fake = createFakeStore(
      { sub1: "PAYMENT_PENDING" },
      { simulateConflict: true },
    );

    const result = await changeSubscriptionStatus(fake.store, {
      subscriptionId: "sub1",
      to: "PAID",
    });

    expect(result).toEqual({ ok: false, error: "CONFLICT" });
  });

  it("refuses a reason longer than the database column", async () => {
    const fake = createFakeStore({ sub1: "DRAFT" });

    const result = await changeSubscriptionStatus(fake.store, {
      subscriptionId: "sub1",
      to: "CANCELLED",
      reason: "x".repeat(MAX_REASON_LENGTH + 1),
    });

    expect(result).toEqual({ ok: false, error: "INVALID_REASON" });
    expect(fake.savedChanges).toHaveLength(0);
  });

  it("stores an empty reason as null", async () => {
    const fake = createFakeStore({ sub1: "DRAFT" });

    await changeSubscriptionStatus(fake.store, {
      subscriptionId: "sub1",
      to: "CANCELLED",
      reason: "   ",
    });

    expect(fake.savedChanges[0]?.reason).toBeNull();
  });
});