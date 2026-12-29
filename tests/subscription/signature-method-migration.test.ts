import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const MIGRATION_SQL = readFileSync(
  fileURLToPath(
    new URL(
      "../../prisma/migrations/20261228090000_signature_method_and_proof/migration.sql",
      import.meta.url,
    ),
  ),
  "utf8",
);

describe("signature method migration", () => {
  it("describes the signatures already saved as SMS ones", () => {
    expect(MIGRATION_SQL).toContain(`"method" VARCHAR(20) NOT NULL DEFAULT 'SMS'`);
  });

  it("requires the code of an SMS signature and the proof of a simple one", () => {
    expect(MIGRATION_SQL).toContain(`"method" = 'SMS' AND "challengeId" IS NOT NULL`);
    expect(MIGRATION_SQL).toContain(`"signedByUserId" IS NOT NULL`);
    expect(MIGRATION_SQL).toContain(`"documentVersion" IS NOT NULL`);
  });

  it("keeps the proof append-only and changes no saved row", () => {
    expect(MIGRATION_SQL).not.toMatch(/DROP TRIGGER|DISABLE TRIGGER|UPDATE "|DELETE FROM/);
    expect(MIGRATION_SQL).not.toContain("ON DELETE CASCADE");
  });
});
