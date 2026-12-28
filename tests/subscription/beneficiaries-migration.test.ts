import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { MAX_BENEFICIARIES } from "@/server/subscription/beneficiaries/validate-beneficiaries";

const MIGRATION_SQL = readFileSync(
  fileURLToPath(
    new URL(
      "../../prisma/migrations/20261228150000_birth_place_and_beneficiaries/migration.sql",
      import.meta.url,
    ),
  ),
  "utf8",
);

describe("birth place and beneficiaries migration", () => {
  it("only adds: no saved row is changed or removed", () => {
    expect(MIGRATION_SQL).not.toMatch(/\bDROP\b|\bTRUNCATE\b|UPDATE "|DELETE FROM|ON DELETE CASCADE/);
    expect(MIGRATION_SQL).toContain('ADD COLUMN "birthPlace" VARCHAR(100);');
  });

  it("limits the beneficiaries like the code does", () => {
    expect(MIGRATION_SQL).toContain(`"position" BETWEEN 1 AND ${MAX_BENEFICIARIES}`);
  });

  it("enables row level security on the table", () => {
    expect(MIGRATION_SQL).toContain(
      'ALTER TABLE "SubscriptionBeneficiary" ENABLE ROW LEVEL SECURITY;',
    );
  });
});
