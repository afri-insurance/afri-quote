import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const MIGRATION_SQL = readFileSync(
  fileURLToPath(
    new URL(
      "../../prisma/migrations/20261220180000_subscription_signature/migration.sql",
      import.meta.url,
    ),
  ),
  "utf8",
);

describe("SubscriptionSignature table migration", () => {
  it("enables row level security on the table", () => {
    expect(MIGRATION_SQL).toContain(
      'ALTER TABLE "SubscriptionSignature" ENABLE ROW LEVEL SECURITY;',
    );
  });

  it("makes the proof of signature append-only", () => {
    expect(MIGRATION_SQL).toContain(
      'BEFORE UPDATE OR DELETE ON "SubscriptionSignature"',
    );
    expect(MIGRATION_SQL).toContain("RAISE EXCEPTION");
  });

  it("allows one signature per subscription and one per SMS code", () => {
    expect(MIGRATION_SQL).toContain(
      'CREATE UNIQUE INDEX "SubscriptionSignature_subscriptionId_key"',
    );
    expect(MIGRATION_SQL).toContain(
      'CREATE UNIQUE INDEX "SubscriptionSignature_challengeId_key"',
    );
  });

  it("never deletes signatures through a cascade", () => {
    expect(MIGRATION_SQL).not.toContain("ON DELETE CASCADE");
    expect(MIGRATION_SQL.match(/ON DELETE RESTRICT/g)).toHaveLength(2);
  });
});