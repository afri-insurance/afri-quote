import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { SIGNATURE_CODE_MAX_ATTEMPTS } from "@/server/subscription/signature/signature-code";

const MIGRATION_SQL = readFileSync(
  fileURLToPath(
    new URL(
      "../../prisma/migrations/20261220120000_signature_challenge/migration.sql",
      import.meta.url,
    ),
  ),
  "utf8",
);

describe("SignatureChallenge table migration", () => {
  it("enables row level security on the table", () => {
    expect(MIGRATION_SQL).toContain(
      'ALTER TABLE "SignatureChallenge" ENABLE ROW LEVEL SECURITY;',
    );
  });

  it("only stores a hash of the code, never the code", () => {
    expect(MIGRATION_SQL).toContain(`CHECK ("codeHash" ~ '^[0-9a-f]{64}$')`);
    expect(MIGRATION_SQL).not.toMatch(/"code"\s/);
  });

  it("limits wrong codes like the code does", () => {
    expect(MIGRATION_SQL).toContain(
      `CHECK ("attempts" BETWEEN 0 AND ${SIGNATURE_CODE_MAX_ATTEMPTS})`,
    );
  });

  it("never deletes challenges through a cascade", () => {
    expect(MIGRATION_SQL).toMatch(
      /"SignatureChallenge_subscriptionId_fkey"[^;]*ON DELETE RESTRICT/,
    );
    expect(MIGRATION_SQL).not.toContain("ON DELETE CASCADE");
  });
});