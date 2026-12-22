import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { TRAVEL_ORDER_STATUSES } from "@/server/travel/order-status";

const MIGRATION_SQL = readFileSync(
  fileURLToPath(
    new URL(
      "../../prisma/migrations/20261222140000_travel_order/migration.sql",
      import.meta.url,
    ),
  ),
  "utf8",
);

describe("travel order migration", () => {
  it("only accepts the statuses known by the code", () => {
    const list = TRAVEL_ORDER_STATUSES.map((status) => `'${status}'`).join(", ");
    expect(MIGRATION_SQL).toContain(`CHECK ("status" IN (${list}))`);
  });

  it("allows one order per quote unless its payment failed", () => {
    expect(MIGRATION_SQL).toContain(
      `ON "TravelOrder"("quoteCode") WHERE "status" <> 'PAYMENT_FAILED'`,
    );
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