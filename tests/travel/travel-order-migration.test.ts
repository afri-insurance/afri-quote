import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { TRAVEL_ORDER_STATUSES } from "@/server/travel/order-status";

function readMigration(name: string): string {
  const url = new URL(`../../prisma/migrations/${name}/migration.sql`, import.meta.url);
  return readFileSync(fileURLToPath(url), "utf8");
}

const MIGRATION_SQL = readMigration("20261222140000_travel_order");
const LONG_CODE_SQL = readMigration("20261223090000_travel_order_long_quote_code");

describe("travel order migration", () => {
  it("only accepts the statuses known by the code", () => {
    const list = TRAVEL_ORDER_STATUSES.map((status) => `'${status}'`).join(", ");
    expect(MIGRATION_SQL).toContain(`CHECK ("status" IN (${list}))`);
  });

  it("allows one order per quote unless its payment failed, even with a long code", () => {
    const created = LONG_CODE_SQL.indexOf(
      `ON "TravelOrder"(md5("quoteCode")) WHERE "status" <> 'PAYMENT_FAILED'`,
    );
    const dropped = LONG_CODE_SQL.indexOf('DROP INDEX "TravelOrder_one_active_per_quote";');
    expect(created).toBeGreaterThan(-1);
    expect(dropped).toBeGreaterThan(created);
  });

  it("protects orders from deletion and from changes to the amount", () => {
    expect(MIGRATION_SQL).toContain('BEFORE UPDATE OR DELETE ON "TravelOrder"');
    expect(MIGRATION_SQL).toContain('NEW."amount" <> OLD."amount"');
  });

  it("blocks access through the Supabase Data API", () => {
    for (const table of ["TravelQuote", "TravelOrder"]) {
      expect(MIGRATION_SQL).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY;`);
    }
  });
});