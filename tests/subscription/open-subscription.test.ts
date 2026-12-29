import { describe, expect, it } from "vitest";

import {
  expiryDateOf,
  isInProgress,
  pickInProgress,
} from "@/server/subscription/open-subscription";
import type { SubscriptionStatus } from "@/server/subscription/statuses";

import { daysAgo, NOW } from "./fake-creation-store";

const EXPIRING: SubscriptionStatus[] = ["DRAFT", "DETAILS_COMPLETED", "SIGNED"];

describe("expiryDateOf", () => {
  it.each(EXPIRING)("is 14 days after the last activity for %s", (status) => {
    const updatedAt = new Date("2026-12-20T08:30:00Z");
    expect(expiryDateOf({ status, updatedAt })).toEqual(new Date("2027-01-03T08:30:00Z"));
  });

  it.each<SubscriptionStatus>(["PAYMENT_PENDING", "PAID", "CONTRACT_ISSUED", "CANCELLED"])(
    "does not exist for %s",
    (status) => {
      expect(expiryDateOf({ status, updatedAt: NOW })).toBeNull();
    },
  );
});

describe("isInProgress", () => {
  it.each(EXPIRING)("hides %s from 14 days without activity", (status) => {
    const limit = daysAgo(14);
    const justBefore = new Date(limit.getTime() + 1);
    expect(isInProgress({ status, updatedAt: justBefore }, NOW)).toBe(true);
    expect(isInProgress({ status, updatedAt: limit }, NOW)).toBe(false);
  });

  it("never hides a payment being processed, whatever its age", () => {
    expect(isInProgress({ status: "PAYMENT_PENDING", updatedAt: daysAgo(90) }, NOW)).toBe(
      true,
    );
  });

  it.each<SubscriptionStatus>(["PAID", "CONTRACT_ISSUED", "CANCELLED"])(
    "is false for %s",
    (status) => {
      expect(isInProgress({ status, updatedAt: NOW }, NOW)).toBe(false);
    },
  );
});

describe("pickInProgress", () => {
  it("takes the latest activity", () => {
    const older = { status: "SIGNED" as const, updatedAt: daysAgo(3) };
    const newer = { status: "DRAFT" as const, updatedAt: daysAgo(1) };
    expect(pickInProgress([older, newer], NOW)).toBe(newer);
  });

  it("takes a payment being processed before anything more recent", () => {
    const paying = { status: "PAYMENT_PENDING" as const, updatedAt: daysAgo(5) };
    const newer = { status: "DRAFT" as const, updatedAt: NOW };
    expect(pickInProgress([newer, paying], NOW)).toBe(paying);
  });

  it("finds nothing when everything is paid or expired", () => {
    expect(
      pickInProgress(
        [
          { status: "PAID", updatedAt: NOW },
          { status: "DRAFT", updatedAt: daysAgo(20) },
        ],
        NOW,
      ),
    ).toBeNull();
  });
});
