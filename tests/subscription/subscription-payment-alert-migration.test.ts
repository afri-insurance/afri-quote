import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

function readMigration(name: string): string {
  const url = new URL(`../../prisma/migrations/${name}/migration.sql`, import.meta.url);
  return readFileSync(fileURLToPath(url), "utf8");
}

describe("SubscriptionPayment alert migration", () => {
  it("adds a column that can stay empty, so existing payments are kept", () => {
    expect(readMigration("20261223180000_subscription_payment_alert")).toContain(
      'ALTER TABLE "SubscriptionPayment" ADD COLUMN "alertedAt" TIMESTAMP(3);',
    );
  });

  it("is not blocked by the trigger that protects payments", () => {
    const sql = readMigration("20261221120000_subscription_payment");
    const locked = [...sql.matchAll(/NEW\."(\w+)" <> OLD\."\w+"/g)].map((match) => match[1]);
    expect(locked).toEqual(["subscriptionId", "channel", "amount", "paymentPhone", "createdAt"]);
  });
});
