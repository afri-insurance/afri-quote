import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  transaction: vi.fn(),
  advance: vi.fn(),
  notify: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    subscriptionPayment: { findMany: mocks.findMany },
    $transaction: mocks.transaction,
  },
}));
vi.mock("@/server/subscription/payment/process-payment", () => ({
  advanceSubscriptionPayment: mocks.advance,
  notifySubscriptionPayment: mocks.notify,
}));
vi.mock("@/server/subscription/payment/payment-recovery-service", () => ({
  paymentRecoveryDependencies: {},
}));

import { GET } from "@/app/api/cron/subscription-payments/route";
import {
  findOpenSubscriptionPaymentIds,
  prismaPaymentRecoveryStore,
} from "@/server/subscription/payment/prisma-payment-recovery-store";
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
  mocks.findMany
    .mockResolvedValueOnce([{ id: "1" }])
    .mockResolvedValueOnce([{ id: "2" }])
    .mockResolvedValue([]);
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
  it("takes the most important needs first, each payment once", async () => {
    expect(await findOpenSubscriptionPaymentIds(25, { hasStaffMailbox: true })).toEqual([
      "1",
      "2",
    ]);
    const queries = mocks.findMany.mock.calls.map(([query]) => query);
    expect(queries.map((query) => query.take)).toEqual([25, 24, 23, 23]);
    expect(queries[3].where.id).toEqual({ notIn: ["1", "2"] });
    const paid = { status: "SUCCESS", subscription: { statusId: statusIdOf("PAID") } };
    expect(queries.map((query) => query.where)).toMatchObject([
      { status: "PENDING", subscription: { statusId: statusIdOf("PAYMENT_PENDING") } },
      { ...paid, customerNotifiedAt: null },
      { status: "REVIEW", alertedAt: null },
      { ...paid, staffNotifiedAt: null },
    ]);
  });

  it("does not look for staff emails while there is no mailbox", async () => {
    await findOpenSubscriptionPaymentIds(25, { hasStaffMailbox: false });
    expect(mocks.findMany).toHaveBeenCalledTimes(3);
  });

  it("never lets the emails take the place of pending payments", async () => {
    expect(await findOpenSubscriptionPaymentIds(1, { hasStaffMailbox: true })).toEqual(["1"]);
    expect(mocks.findMany).toHaveBeenCalledTimes(1);
  });
});

describe("sendOnce", () => {
  function fakeTransaction(options: { locked: boolean; unsent: boolean }) {
    const update = vi.fn();
    mocks.transaction.mockImplementation((run) =>
      run({
        $queryRaw: vi.fn(async () => (options.locked ? [{ id: "1" }] : [])),
        subscriptionPayment: { count: vi.fn(async () => (options.unsent ? 1 : 0)), update },
      }),
    );
    return update;
  }

  it("sends, then writes the date", async () => {
    const update = fakeTransaction({ locked: true, unsent: true });
    await prismaPaymentRecoveryStore.sendOnce("1", "customerNotifiedAt", async () => true);
    expect(update.mock.calls[0][0]).toMatchObject({
      where: { id: "1" },
      data: { customerNotifiedAt: expect.any(Date) },
    });
  });

  it.each([
    ["someone else is sending it", { locked: false, unsent: true }],
    ["it was just sent", { locked: true, unsent: false }],
  ])("does not send when %s", async (_label, state) => {
    fakeTransaction(state);
    const send = vi.fn(async () => true);
    await prismaPaymentRecoveryStore.sendOnce("1", "staffNotifiedAt", send);
    expect(send).not.toHaveBeenCalled();
  });

  it("writes nothing when the email did not leave", async () => {
    const update = fakeTransaction({ locked: true, unsent: true });
    await prismaPaymentRecoveryStore.sendOnce("1", "staffNotifiedAt", async () => false);
    await expect(
      prismaPaymentRecoveryStore.sendOnce("1", "staffNotifiedAt", async () => {
        throw new Error("refused");
      }),
    ).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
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
