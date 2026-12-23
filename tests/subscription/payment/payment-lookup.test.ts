import { beforeEach, describe, expect, it, vi } from "vitest";

import { findPaymentTransaction } from "@/server/subscription/payment/payment-lookup";

type Transaction = { ptn: string; trid: string };

const verifyTx =
  vi.fn<(params: { ptn?: string; trid?: string }) => Promise<Transaction[]>>();
const OURS: Transaction = { ptn: "PTN-9", trid: "pay-1" };
const OTHER: Transaction = { ptn: "PTN-OTHER", trid: "pay-2" };

const find = (ptn: string | null = "PTN-9") =>
  findPaymentTransaction(verifyTx, { ptn, reference: "pay-1" });

beforeEach(() => {
  verifyTx.mockReset();
});

describe("findPaymentTransaction", () => {
  it("asks with our reference alone first, and stops when the payment is found", async () => {
    verifyTx.mockResolvedValue([OTHER, OURS]);
    expect(await find()).toEqual(OURS);
    expect(verifyTx.mock.calls).toEqual([[{ trid: "pay-1" }]]);
  });

  it("asks again with both references when the payment is not found", async () => {
    verifyTx.mockResolvedValueOnce([]).mockResolvedValueOnce([OURS]);
    expect(await find()).toEqual(OURS);
    expect(verifyTx.mock.calls).toEqual([
      [{ trid: "pay-1" }],
      [{ ptn: "PTN-9", trid: "pay-1" }],
    ]);
  });

  it("asks again with both references when the first question gets no answer", async () => {
    verifyTx.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce([OURS]);
    expect(await find()).toEqual(OURS);
  });

  it("asks once when we do not have the Smobilpay reference", async () => {
    verifyTx.mockResolvedValue([]);
    expect(await find(null)).toBeNull();
    expect(verifyTx.mock.calls).toEqual([[{ trid: "pay-1" }]]);
  });

  it("finds the payment with our reference when we have no other", async () => {
    verifyTx.mockResolvedValue([OTHER, OURS]);
    expect(await find(null)).toEqual(OURS);
  });

  it.each(["PTN-9", null])("never takes another payment for ours (ptn %s)", async (ptn) => {
    verifyTx.mockResolvedValue([OTHER]);
    expect(await find(ptn)).toBeNull();
  });

  it("answers null when Smobilpay cannot be reached", async () => {
    verifyTx.mockRejectedValue(new Error("down"));
    expect(await find()).toBeNull();
  });
});
