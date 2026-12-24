import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  advance: vi.fn(),
  notify: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { subscriptionPayment: { findMany: mocks.findMany } },
}));
vi.mock("@/server/subscription/payment/process-payment", () => ({
  advanceSubscriptionPayment: mocks.advance,
  notifySubscriptionPayment: mocks.notify,
}));
vi.mock("@/server/subscription/payment/payment-recovery-service", () => ({
  paymentRecoveryDependencies: {},
}));

import { GET } from "@/app/api/cron/subscription-payments/route";
import { findOpenSubscriptionPaymentIds } from "@/server/subscription/payment/prisma-payment-recovery-store";
import { recoverSubscriptionPayments } from "@/server/subscription/payment/recover-payments";
import { statusIdOf } from "@/server/subscription/statuses";

const SECRET = "test-only-value";

function call(authorization?: string) {
  return GET(
    new Request("http://localhost/api/cron/subscription-payments", {
      headers: authorization ? { authorization } : {},
    }),
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("CRON_SECRET", SECRET);
  mocks.findMany.mockResolvedValueOnce([{ id: "1" }]).mockResolvedValueOnce([{ id: "2" }]);
});

describe("recovery route", () => {
  it("is closed without the right secret", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("handles the open payments", async () => {
    const response = await call(`Bearer ${SECRET}`);
    expect(await response.json()).toEqual({ found: 2, handled: 2 });
    expect(mocks.advance).toHaveBeenCalledTimes(2);
    expect(mocks.notify).toHaveBeenCalledTimes(2);
  });

  it("answers 503 when the database is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.findMany.mockReset().mockRejectedValue(new Error("database down"));
    expect((await call(`Bearer ${SECRET}`)).status).toBe(503);
  });
});

describe("findOpenSubscriptionPaymentIds", () => {
  it("takes pending payments first, then the reviews not alerted yet", async () => {
    expect(await findOpenSubscriptionPaymentIds(25)).toEqual(["1", "2"]);
    expect(mocks.findMany.mock.calls[0][0]).toMatchObject({
      where: {
        status: "PENDING",
        subscription: { statusId: statusIdOf("PAYMENT_PENDING") },
      },
      take: 25,
    });
    expect(mocks.findMany.mock.calls[1][0]).toMatchObject({
      where: { status: "REVIEW", alertedAt: null },
      take: 24,
    });
  });

  it("never lets the alerts take the place of pending payments", async () => {
    expect(await findOpenSubscriptionPaymentIds(1)).toEqual(["1"]);
    expect(mocks.findMany).toHaveBeenCalledTimes(1);
  });
});

describe("recoverSubscriptionPayments", () => {
  it("continues when one payment fails, and stops when time is over", async () => {
    const advance = vi.fn(async (id: string) => {
      if (id === "2") throw new Error("problem");
    });
    const logError = vi.fn();
    const result = await recoverSubscriptionPayments({
      findOpenPaymentIds: async () => ["1", "2", "3", "4", "5", "6"],
      advance,
      notify: async () => {},
      hasTimeLeft: vi.fn().mockReturnValueOnce(true).mockReturnValue(false),
      logError,
    });
    expect(result).toEqual({ found: 6, handled: 4 });
    expect(advance).toHaveBeenCalledTimes(5);
    expect(logError).toHaveBeenCalledTimes(1);
  });
});
