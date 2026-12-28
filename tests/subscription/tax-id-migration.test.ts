import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, it } from "vitest";

it("only adds an optional NIU column", () => {
  const sql = readFileSync(
    fileURLToPath(
      new URL(
        "../../prisma/migrations/20261228170000_policyholder_tax_id/migration.sql",
        import.meta.url,
      ),
    ),
    "utf8",
  );
  const statements = sql.replace(/^--.*$/gm, "").trim();
  expect(statements).toBe('ALTER TABLE "SubscriptionPerson" ADD COLUMN "taxId" VARCHAR(50);');
});
