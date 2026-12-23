import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  findTravelTransactions,
  type PaymentLookupDependencies,
} from "@/server/travel/smobilpay-payment-lookup";

const verifyTx = vi.fn<PaymentLookupDependencies["verifyTx"]>();
const log = vi.fn<PaymentLookupDependencies["log"]>();
const ORDER = { id: "427476", ptn: "PTN-1" };
const OURS = { ptn: "PTN-1", trid: "427476", status: "ERRORED", errorCode: 703108 };
const OTHER = { ptn: "PTN-OLD", trid: "427476", status: "SUCCESS" };

const find = (order: { id: string; ptn: string | null } = ORDER) =>
  findTravelTransactions({ verifyTx, log }, order);

beforeEach(() => {
  verifyTx.mockReset();
  log.mockReset();
});

describe("findTravelTransactions", () => {
  it("asks with our number alone first, and stops when the payment is found", async () => {
    verifyTx.mockResolvedValue([OURS]);
    expect(await find()).toEqual([OURS]);
    expect(verifyTx.mock.calls).toEqual([[{ trid: "427476" }]]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining("703108"));
  });

  it("asks with both numbers when the first answer is empty or fails", async () => {
    verifyTx.mockResolvedValueOnce([]).mockResolvedValueOnce([OURS]);
    expect(await find()).toEqual([OURS]);
    expect(verifyTx).toHaveBeenLastCalledWith({ ptn: "PTN-1", trid: "427476" });

    verifyTx.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce([OURS]);
    expect(await find()).toEqual([OURS]);
  });

  it("never takes an older payment with the same number for ours", async () => {
    verifyTx.mockResolvedValue([OTHER]);
    expect(await find()).toEqual([]);
  });

  it("asks once when Smobilpay gave no reference", async () => {
    verifyTx.mockResolvedValue([OTHER]);
    expect(await find({ id: "427476", ptn: null })).toEqual([OTHER]);
    expect(verifyTx).toHaveBeenCalledTimes(1);
  });

  it("fails only when Smobilpay answers nothing at all", async () => {
    verifyTx.mockRejectedValue(new Error("down"));
    await expect(find()).rejects.toThrow("down");
  });
});
