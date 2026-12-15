import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { INSURED_ROLES } from "@/server/subscription/products/types";

const MIGRATION_SQL = readFileSync(
  fileURLToPath(
    new URL(
      "../../prisma/migrations/20261214230000_subscription_person/migration.sql",
      import.meta.url,
    ),
  ),
  "utf8",
);

describe("SubscriptionPerson table migration", () => {
  it("enables row level security on the table", () => {
    expect(MIGRATION_SQL).toContain(
      'ALTER TABLE "SubscriptionPerson" ENABLE ROW LEVEL SECURITY;',
    );
  });

  it("only accepts the roles known by the code", () => {
    const roleList = INSURED_ROLES.map((role) => `'${role}'`).join(", ");

    expect(MIGRATION_SQL).toContain(`CHECK ("role" IN (${roleList}))`);
  });

  it("never deletes persons through a cascade", () => {
    expect(MIGRATION_SQL).toMatch(
      /"SubscriptionPerson_subscriptionId_fkey"[^;]*ON DELETE RESTRICT/,
    );
    expect(MIGRATION_SQL).not.toContain("ON DELETE CASCADE");
  });
});