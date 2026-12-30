import { AxiosError, type AxiosResponse } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  resolvePayItem: vi.fn(),
  requestQuote: vi.fn(),
  collect: vi.fn(),
  verifyTx: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/smobilpay/cashout-pay-item", () => ({
  resolveCashoutPayItem: mocks.resolvePayItem,
}));
vi.mock("@/services/smobilpay.service", () => ({
  smobilpayService: {
    requestQuote: mocks.requestQuote,
    collect: mocks.collect,
    verifyTx: mocks.verifyTx,
  },
}));

import { collectTravelPayment } from "@/server/travel/smobilpay-travel-collector";

const REQUEST = {
  reference: "ORDER-1",
  channel: "om",
  amount: 8805,
  paymentPhone: "237690000000",
  customerPhone: "237691111111",
  customerName: "Test Customer",
  customerEmail: "customer@example.com",
  customerAddress: "1 Test Street, Douala",
} as const;

/** Same shape as the errors thrown by the Smobilpay service. */
function httpError(status: number): Error {
  const cause = new AxiosError("refused", undefined, undefined, undefined, {
    status,
  } as AxiosResponse);
  return new Error("refused", { cause });
}

describe("payment request sent to Smobilpay", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.resolvePayItem.mockResolvedValue({ ok: true, data: { payItemId: "ITEM-1" } });
    mocks.requestQuote.mockResolvedValue({ quoteId: "S3P-QUOTE-1" });
    mocks.collect.mockResolvedValue({ ptn: "PTN-1", status: "PENDING" });
  });

  it("sends the same fields as before, with our order id", async () => {
    expect(await collectTravelPayment(REQUEST)).toEqual({
      kind: "SENT",
      ptn: "PTN-1",
      providerStatus: "PENDING",
    });
    expect(mocks.requestQuote).toHaveBeenCalledWith({ amount: 8805, payItemId: "ITEM-1" });
    expect(mocks.collect).toHaveBeenCalledWith({
      quoteId: "S3P-QUOTE-1",
      customerPhonenumber: "237691111111",
      customerEmailaddress: "customer@example.com",
      customerName: "Test Customer",
      customerAddress: "1 Test Street, Douala",
      serviceNumber: "237690000000",
      trid: "ORDER-1",
    });
  });

  it("answers NOT_SENT when it fails before the payment request", async () => {
    mocks.requestQuote.mockRejectedValue(new Error("refused"));
    expect(await collectTravelPayment(REQUEST)).toEqual({ kind: "NOT_SENT" });

    mocks.resolvePayItem.mockResolvedValue({ ok: false });
    expect(await collectTravelPayment(REQUEST)).toEqual({ kind: "NOT_SENT" });
    expect(mocks.collect).not.toHaveBeenCalled();
  });

  it("answers NOT_SENT for a clear refusal only if Smobilpay knows no payment", async () => {
    mocks.collect.mockRejectedValue(httpError(400));
    mocks.verifyTx.mockResolvedValue([]);
    expect(await collectTravelPayment(REQUEST)).toEqual({ kind: "NOT_SENT" });

    mocks.verifyTx.mockResolvedValue([{ ptn: "PTN-1" }]);
    expect(await collectTravelPayment(REQUEST)).toEqual({ kind: "UNKNOWN" });

    mocks.verifyTx.mockRejectedValue(new Error("no answer"));
    expect(await collectTravelPayment(REQUEST)).toEqual({ kind: "UNKNOWN" });

    mocks.collect.mockRejectedValue(httpError(500));
    mocks.verifyTx.mockResolvedValue([]);
    expect(await collectTravelPayment(REQUEST)).toEqual({ kind: "UNKNOWN" });
  });

  it("answers UNKNOWN when the customer may have been charged", async () => {
    mocks.collect.mockRejectedValue(new Error("timeout"));
    expect(await collectTravelPayment(REQUEST)).toEqual({ kind: "UNKNOWN" });

    mocks.collect.mockResolvedValue({ status: "PENDING" });
    expect(await collectTravelPayment(REQUEST)).toEqual({ kind: "UNKNOWN" });
  });
});
