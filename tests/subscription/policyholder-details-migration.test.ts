import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, it } from "vitest";

it.each([
  [
    "20261228170000_policyholder_tax_id",
    'ALTER TABLE "SubscriptionPerson" ADD COLUMN "taxId" VARCHAR(50);',
  ],
  [
    "20261228190000_policyholder_address_occupation",
    'ALTER TABLE "SubscriptionPerson" ADD COLUMN "address" VARCHAR(200), ADD COLUMN "occupation" VARCHAR(100);',
  ],
])("%s only adds optional columns", (migration, expected) => {
  const sql = readFileSync(
    fileURLToPath(
      new URL(`../../prisma/migrations/${migration}/migration.sql`, import.meta.url),
    ),
    "utf8",
  );
  const statements = sql.replace(/^--.*$/gm, "").trim().replace(/\s+/g, " ");
  expect(statements).toBe(expected);
});
