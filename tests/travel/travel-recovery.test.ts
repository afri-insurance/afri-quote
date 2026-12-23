import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findIds: vi.fn(),
  advance: vi.fn(),
  notify: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/travel/prisma-travel-order-process-store", () => ({
  findUnfinishedTravelOrderIds: mocks.findIds,
}));
vi.mock("@/server/travel/process-travel-order", () => ({
  advanceTravelOrder: mocks.advance,
  notifyTravelOrder: mocks.notify,
}));
vi.mock("@/server/travel/travel-order-service", () => ({ travelOrderDependencies: {} }));

import { GET } from "@/app/api/cron/travel-orders/route";
import { recoverTravelOrders } from "@/server/travel/recover-travel-orders";

const SECRET = "test-only-value";

function call(authorization?: string) {
  return GET(
    new Request("http://localhost/api/cron/travel-orders", {
      headers: authorization ? { authorization } : {},
    }),
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("CRON_SECRET", SECRET);
  mocks.findIds.mockResolvedValue(["1", "2"]);
});

describe("recovery route", () => {
  it("is closed without the right secret", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect(mocks.findIds).not.toHaveBeenCalled();
  });

  it("finishes the open orders", async () => {
    const response = await call(`Bearer ${SECRET}`);
    expect(await response.json()).toEqual({ found: 2, handled: 2 });
    expect(mocks.advance).toHaveBeenCalledTimes(2);
    expect(mocks.notify).toHaveBeenCalledTimes(2);
  });

  it("answers 503 when the database is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.findIds.mockRejectedValue(new Error("database down"));
    expect((await call(`Bearer ${SECRET}`)).status).toBe(503);
  });
});

describe("recoverTravelOrders", () => {
  it("continues when one order fails, and stops when time is over", async () => {
    const advance = vi.fn(async (id: string) => {
      if (id === "2") throw new Error("problem");
    });
    const hasTimeLeft = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
    const result = await recoverTravelOrders({
      findUnfinishedOrderIds: async () => ["1", "2", "3", "4", "5", "6"],
      advance,
      notify: async () => {},
      hasTimeLeft,
      logError: () => {},
    });
    expect(result).toEqual({ found: 6, handled: 4 });
    expect(advance).toHaveBeenCalledTimes(5);
  });
});
