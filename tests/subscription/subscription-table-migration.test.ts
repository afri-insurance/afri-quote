import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const MIGRATION_SQL = readFileSync(
  fileURLToPath(
    new URL(
      "../../prisma/migrations/20261213040000_subscription_table/migration.sql",
      import.meta.url,
    ),
  ),
  "utf8",
);

describe("Subscription table migration", () => {
  it("enables row level security on the table", () => {
    expect(MIGRATION_SQL).toContain(
      'ALTER TABLE "Subscription" ENABLE ROW LEVEL SECURITY;',
    );
  });

  it("refuses a zero or negative premium", () => {
    expect(MIGRATION_SQL).toContain('CHECK ("premiumAmount" > 0)');
  });

  it("never deletes subscriptions when a user or a status is deleted", () => {
    expect(MIGRATION_SQL).toMatch(
      /"Subscription_userId_fkey"[^;]*ON DELETE RESTRICT/,
    );
    expect(MIGRATION_SQL).toMatch(
      /"Subscription_statusId_fkey"[^;]*ON DELETE RESTRICT/,
    );
    expect(MIGRATION_SQL).not.toContain("ON DELETE CASCADE");
  });

  it("starts every subscription as DRAFT (status id 1)", () => {
    expect(MIGRATION_SQL).toContain('"statusId" INTEGER NOT NULL DEFAULT 1');
  });
});