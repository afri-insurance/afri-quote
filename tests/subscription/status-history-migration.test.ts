import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const MIGRATION_SQL = readFileSync(
  fileURLToPath(
    new URL(
      "../../prisma/migrations/20261213050000_subscription_status_history/migration.sql",
      import.meta.url,
    ),
  ),
  "utf8",
);

describe("SubscriptionStatusHistory table migration", () => {
  it("enables row level security on the table", () => {
    expect(MIGRATION_SQL).toContain(
      'ALTER TABLE "SubscriptionStatusHistory" ENABLE ROW LEVEL SECURITY;',
    );
  });

  it("makes the audit trail append-only", () => {
    expect(MIGRATION_SQL).toContain(
      'BEFORE UPDATE OR DELETE ON "SubscriptionStatusHistory"',
    );
    expect(MIGRATION_SQL).toContain("RAISE EXCEPTION");
  });

  it("never deletes history rows through a cascade", () => {
    expect(MIGRATION_SQL).not.toContain("ON DELETE CASCADE");
    expect(MIGRATION_SQL.match(/ON DELETE RESTRICT/g)).toHaveLength(3);
  });
});