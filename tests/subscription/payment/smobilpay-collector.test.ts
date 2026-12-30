import { AxiosError, type AxiosResponse } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

import { toError } from "@/lib/http/errors";
import { collectWithSmobilpay } from "@/server/subscription/payment/smobilpay-collector";
import { collectTravelPayment } from "@/server/travel/smobilpay-travel-collector";

const REQUEST = {
  reference: "pay-1",
  channel: "momo",
  amount: 4500,
  paymentPhone: "+237690000000",
  customerPhone: "+237691111111",
  customerName: "Test Customer",
  customerEmail: "customer@example.com",
} as const;

/** Same shape as the errors thrown by the Smobilpay service. */
function httpError(status: number, data: unknown = {}): Error {
  return toError(
    new AxiosError("refused", "ERR_BAD_REQUEST", undefined, undefined, {
      status,
      data,
    } as AxiosResponse),
  );
}

let logged: string[];

beforeEach(() => {
  vi.resetAllMocks();
  logged = [];
  vi.spyOn(console, "error").mockImplementation((...parts) => {
    logged.push(parts.map(String).join(" "));
  });
  mocks.resolvePayItem.mockResolvedValue({ ok: true, data: { payItemId: "ITEM-1" } });
  mocks.requestQuote.mockResolvedValue({ quoteId: "QUOTE-1" });
  mocks.collect.mockResolvedValue({ ptn: "PTN-1", status: "PENDING" });
  mocks.verifyTx.mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("subscription payment request sent to Smobilpay", () => {
  it("sends the same fields as before, with our reference", async () => {
    expect(await collectWithSmobilpay(REQUEST)).toEqual({
      kind: "SENT",
      ptn: "PTN-1",
      providerStatus: "PENDING",
    });
    expect(mocks.requestQuote).toHaveBeenCalledWith({ amount: 4500, payItemId: "ITEM-1" });
    expect(mocks.collect).toHaveBeenCalledWith({
      quoteId: "QUOTE-1",
      customerPhonenumber: "237691111111",
      customerEmailaddress: "customer@example.com",
      customerName: "Test Customer",
      serviceNumber: "237690000000",
      trid: "pay-1",
    });
    expect(logged).toEqual([]);
  });

  it("answers NOT_SENT when it fails before the payment request", async () => {
    mocks.requestQuote.mockRejectedValue(httpError(500));
    expect(await collectWithSmobilpay(REQUEST)).toEqual({ kind: "NOT_SENT" });

    mocks.resolvePayItem.mockResolvedValue({ ok: false, error: { code: "CONFIG_ERROR" } });
    expect(await collectWithSmobilpay(REQUEST)).toEqual({ kind: "NOT_SENT" });
    expect(logged[1]).toContain("CONFIG_ERROR");

    mocks.resolvePayItem.mockRejectedValue(new Error("missing setting"));
    expect(await collectWithSmobilpay(REQUEST)).toEqual({ kind: "NOT_SENT" });
    expect(mocks.collect).not.toHaveBeenCalled();
  });

  it("answers NOT_SENT for a clear refusal that Smobilpay did not record", async () => {
    mocks.collect.mockRejectedValue(httpError(400));
    expect(await collectWithSmobilpay(REQUEST)).toEqual({ kind: "NOT_SENT" });
    expect(mocks.verifyTx).toHaveBeenCalledWith({ trid: "pay-1" });
  });

  it("answers UNKNOWN for a refusal if Smobilpay knows a payment or does not answer", async () => {
    mocks.collect.mockRejectedValue(httpError(400));
    mocks.verifyTx.mockResolvedValue([{ ptn: "PTN-1" }]);
    expect(await collectWithSmobilpay(REQUEST)).toEqual({ kind: "UNKNOWN" });

    mocks.verifyTx.mockRejectedValue(new Error("no answer"));
    expect(await collectWithSmobilpay(REQUEST)).toEqual({ kind: "UNKNOWN" });
  });

  it.each([
    ["a server error", httpError(500)],
    ["an HTTP timeout", httpError(408)],
    ["no answer", toError(new AxiosError("timeout", "ECONNABORTED"))],
  ])("answers UNKNOWN for %s", async (_label, error) => {
    mocks.collect.mockRejectedValue(error);
    expect(await collectWithSmobilpay(REQUEST)).toEqual({ kind: "UNKNOWN" });
  });

  it("answers UNKNOWN when Smobilpay gives no payment number", async () => {
    mocks.collect.mockResolvedValue({ status: "PENDING" });
    expect(await collectWithSmobilpay(REQUEST)).toEqual({ kind: "UNKNOWN" });
    expect(logged[0]).toContain("MISSING_PTN");
  });
});

describe.each([
  ["subscription", () => collectWithSmobilpay(REQUEST)],
  ["travel", () => collectTravelPayment({ ...REQUEST, customerAddress: "1 Test Street" })],
])("logs of a failed %s payment request", (_label, send) => {
  const PERSONAL_DATA = /69\d{7}|Test|Customer|example|Street/i;
  const REPEATED = "Test Customer (customer@example.com, 237690000000), 1 Test Street";

  it.each([
    ["quote", mocks.requestQuote],
    ["collect", mocks.collect],
  ])("give the reason of a failed %s", async (step, call) => {
    call.mockRejectedValue(
      httpError(400, { respCode: 702101, devMsg: REPEATED, customerMsg: [{ content: REPEATED }] }),
    );
    await send();
    expect(logged).toEqual([
      `[smobilpay] Payment pay-1: the ${step} step failed. ` +
        "channel=momo amount=4500 status=400 code=702101 cause=Error AxiosError ERR_BAD_REQUEST",
    ]);
    expect(logged[0]).not.toMatch(PERSONAL_DATA);
  });

  it.each([REPEATED, "237690000000", "customer@example.com"])(
    "never repeat personal data found in the error (%s)",
    async (text) => {
      mocks.collect.mockRejectedValue(httpError(400, { error: text, respCode: text }));
      await send();
      mocks.collect.mockRejectedValue(Object.assign(new Error(text), { code: text }));
      await send();
      expect(logged).toHaveLength(2);
      expect(logged.join()).not.toMatch(PERSONAL_DATA);
    },
  );
});
