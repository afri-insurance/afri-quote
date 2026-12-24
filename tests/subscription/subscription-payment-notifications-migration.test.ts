import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

function readMigration(name: string): string {
  const url = new URL(`../../prisma/migrations/${name}/migration.sql`, import.meta.url);
  return readFileSync(fileURLToPath(url), "utf8");
}

describe("SubscriptionPayment notifications migration", () => {
  it.each(["customerNotifiedAt", "staffNotifiedAt"])(
    "adds %s, which can stay empty and is not blocked by the trigger",
    (column) => {
      expect(readMigration("20261224090000_subscription_payment_notifications")).toContain(
        `ALTER TABLE "SubscriptionPayment" ADD COLUMN "${column}" TIMESTAMP(3);`,
      );
      expect(readMigration("20261221120000_subscription_payment")).not.toContain(column);
    },
  );
});
