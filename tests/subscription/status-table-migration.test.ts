import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { SUBSCRIPTION_STATUSES } from "@/server/subscription/statuses";

const MIGRATION_PATH = fileURLToPath(
  new URL(
    "../../prisma/migrations/20261213030000_subscription_status_table/migration.sql",
    import.meta.url,
  ),
);

/** Reads the (id, code) pairs inserted by the migration, in file order. */
function readSeededStatuses(): { id: number; code: string }[] {
  const sql = readFileSync(MIGRATION_PATH, "utf8");
  const rows = sql.matchAll(/\(\s*(\d+)\s*,\s*'([A-Z_]+)'/g);
  return Array.from(rows, ([, id, code]) => ({ id: Number(id), code }));
}

describe("SubscriptionStatus table migration", () => {
  it("seeds exactly the statuses used by the code, in the same order", () => {
    const codes = readSeededStatuses().map((row) => row.code);

    expect(codes).toEqual([...SUBSCRIPTION_STATUSES]);
  });

  it("numbers the statuses from 1 without gaps", () => {
    const ids = readSeededStatuses().map((row) => row.id);

    expect(ids).toEqual(SUBSCRIPTION_STATUSES.map((_, index) => index + 1));
  });

  it("enables row level security on the table", () => {
    const sql = readFileSync(MIGRATION_PATH, "utf8");

    expect(sql).toContain(
      'ALTER TABLE "SubscriptionStatus" ENABLE ROW LEVEL SECURITY;',
    );
  });
});