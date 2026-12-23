import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  PAYMENT_CHANNELS,
  PAYMENT_STATUSES,
} from "@/server/subscription/payment/payment-rules";

const MIGRATION_SQL = readFileSync(
  fileURLToPath(
    new URL(
      "../../prisma/migrations/20261221120000_subscription_payment/migration.sql",
      import.meta.url,
    ),
  ),
  "utf8",
);

const sqlList = (values: readonly string[]) =>
  values.map((value) => `'${value}'`).join(", ");

describe("SubscriptionPayment table migration", () => {
  it("enables row level security on the table", () => {
    expect(MIGRATION_SQL).toContain(
      'ALTER TABLE "SubscriptionPayment" ENABLE ROW LEVEL SECURITY;',
    );
  });

  it("only accepts the channels and statuses known by the code", () => {
    expect(MIGRATION_SQL).toContain(`CHECK ("channel" IN (${sqlList(PAYMENT_CHANNELS)}))`);
    expect(MIGRATION_SQL).toContain(`CHECK ("status" IN (${sqlList(PAYMENT_STATUSES)}))`);
  });

  it("allows one open payment and one successful payment per subscription", () => {
    expect(MIGRATION_SQL).toContain(`WHERE "status" IN ('PENDING', 'REVIEW')`);
    expect(MIGRATION_SQL).toContain(`WHERE "status" = 'SUCCESS'`);
  });

  it("protects payments from deletion and from changes to the amount", () => {
    expect(MIGRATION_SQL).toContain('BEFORE UPDATE OR DELETE ON "SubscriptionPayment"');
    expect(MIGRATION_SQL).toContain('NEW."amount" <> OLD."amount"');
  });

  it("never deletes payments through a cascade", () => {
    expect(MIGRATION_SQL).not.toContain("ON DELETE CASCADE");
    expect(MIGRATION_SQL).toMatch(
      /"SubscriptionPayment_subscriptionId_fkey"[^;]*ON DELETE RESTRICT/,
    );
  });
});