import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  startTravelPayment,
  type CreateOrderResult,
  type NewTravelOrder,
  type StartTravelPaymentInput,
  type TravelCollectRequest,
  type TravelCollectResult,
} from "@/server/travel/start-travel-payment";

const PERSON = {
  title: "M",
  first_name: "Test",
  last_name: "Customer",
  birth_date: "1990-01-01",
  email: "customer@example.com",
  address: "1 Test Street",
};

const REQUEST = {
  subscription_country: "Cameroon",
  language_code: "fr",
  agent_scope: "",
  quote_code: "Q-1",
  policy_holder: [{ ...PERSON, is_policy_beneficiary: 0 }],
  beneficiaries: [
    {
      ...PERSON,
      passport_number: "TEST12345",
      phone_number: "237690000000",
      passeport_exp_date: "2030-01-01",
      city: "Douala",
      destination_country: "France",
      residence_country: "Cameroon",
      nationality: "Cameroon",
    },
  ],
  consents: [],
  payment: { type: "MANAGED_BY_PARTNER" },
  addons: ["UNPAID-OPTION"],
};

const QUOTE = {
  context: {},
  products: [
    { name: "Standard", quote_code: "Q-1", prices: { price_after_discount_incl_tax: "8804.6" } },
  ],
};

const INPUT: StartTravelPaymentInput = {
  productIndex: 0,
  displayedAmount: 8805,
  channel: "om",
  paymentPhone: "690 00 00 00",
  destination: "Europe",
  subscriptionRequest: REQUEST,
};

const getSavedQuote = vi.fn<() => Promise<unknown>>();
const createOrder = vi.fn<(order: NewTravelOrder) => Promise<CreateOrderResult>>();
const newOrderId = vi.fn<() => string>();
const saveProviderReference = vi.fn<(id: string, ptn: string, status: string) => Promise<void>>();
const cancelUnsentOrder = vi.fn<(id: string) => Promise<void>>();
const collect = vi.fn<(request: TravelCollectRequest) => Promise<TravelCollectResult>>();
const logError = vi.fn<(message: string) => void>();

function start(changes: Partial<StartTravelPaymentInput> = {}) {
  return startTravelPayment(
    {
      getSavedQuote,
      store: { createOrder, saveProviderReference, cancelUnsentOrder },
      collect,
      newOrderId,
      logError,
    },
    { ...INPUT, ...changes },
  );
}

describe("startTravelPayment", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getSavedQuote.mockResolvedValue(QUOTE);
    newOrderId.mockReturnValue("ORDER-1");
    createOrder.mockResolvedValue("CREATED");
    collect.mockResolvedValue({ kind: "SENT", ptn: "PTN-1", providerStatus: "PENDING" });
  });

  it("saves the order before asking for the money", async () => {
    expect(await start()).toEqual({ ok: true, orderId: "ORDER-1" });
    expect(createOrder.mock.invocationCallOrder[0]!).toBeLessThan(
      collect.mock.invocationCallOrder[0]!,
    );
    expect(collect.mock.calls[0]![0]).toMatchObject({
      reference: "ORDER-1",
      amount: 8805,
      paymentPhone: "237690000000",
    });
    expect(saveProviderReference).toHaveBeenCalledWith("ORDER-1", "PTN-1", "PENDING");
  });

  it("charges nothing when the database is down", async () => {
    createOrder.mockRejectedValue(new Error("database down"));
    await expect(start()).rejects.toThrow();
    expect(collect).not.toHaveBeenCalled();
  });

  it("refuses a price changed in the browser", async () => {
    expect(await start({ displayedAmount: 1 })).toEqual({ ok: false, error: "PRICE_CHANGED" });
    expect(createOrder).not.toHaveBeenCalled();
    expect(collect).not.toHaveBeenCalled();
  });

  it("rounds the price like the page does", async () => {
    getSavedQuote.mockResolvedValue({
      products: [{ name: "Standard", quote_code: "Q-1", prices: { price_net: "8805.004" } }],
    });
    expect(await start({ displayedAmount: 8805 })).toEqual({ ok: true, orderId: "ORDER-1" });
  });

  it("refuses a page that shows another quote than the saved one", async () => {
    const subscriptionRequest = { ...REQUEST, quote_code: "OLD-TAB" };
    expect(await start({ subscriptionRequest })).toEqual({
      ok: false,
      error: "QUOTE_EXPIRED",
    });
    expect(createOrder).not.toHaveBeenCalled();
  });

  it("removes options that were not paid", async () => {
    await start();
    expect(createOrder.mock.calls[0]![0].subscriptionRequest).toEqual({
      ...REQUEST,
      addons: [],
    });
  });

  it("charges nothing when the quote has expired or does not exist", async () => {
    expect(await start({ productIndex: 5 })).toEqual({ ok: false, error: "QUOTE_EXPIRED" });
    getSavedQuote.mockResolvedValue(null);
    expect(await start()).toEqual({ ok: false, error: "QUOTE_EXPIRED" });
    expect(collect).not.toHaveBeenCalled();
  });

  it("charges nothing when the quote already has an order", async () => {
    createOrder.mockResolvedValue("ALREADY_ORDERED");
    expect(await start()).toEqual({ ok: false, error: "ALREADY_ORDERED" });
    expect(collect).not.toHaveBeenCalled();
  });

  it("draws another number when the first one is already used", async () => {
    newOrderId.mockReturnValueOnce("USED").mockReturnValueOnce("FREE");
    createOrder.mockResolvedValueOnce("ID_TAKEN");
    expect(await start()).toEqual({ ok: true, orderId: "FREE" });
    expect(collect).toHaveBeenCalledOnce();
    expect(collect.mock.calls[0]![0].reference).toBe("FREE");
  });

  it("charges nothing when no number is free", async () => {
    createOrder.mockResolvedValue("ID_TAKEN");
    await expect(start()).rejects.toThrow();
    expect(collect).not.toHaveBeenCalled();
  });

  it.each([
    [{ channel: "card" }, "INVALID_CHANNEL"],
    [{ paymentPhone: "123" }, "INVALID_PHONE"],
    [{ destination: " " }, "INVALID_DATA"],
    [{ subscriptionRequest: { ...REQUEST, beneficiaries: [] } }, "INVALID_DATA"],
  ])("refuses invalid data %#", async (changes, error) => {
    expect(await start(changes)).toEqual({ ok: false, error });
    expect(createOrder).not.toHaveBeenCalled();
  });

  it("lets the customer try again when nothing was sent", async () => {
    collect.mockResolvedValue({ kind: "NOT_SENT" });
    expect(await start()).toEqual({ ok: false, error: "PROVIDER_UNAVAILABLE" });
    expect(cancelUnsentOrder).toHaveBeenCalledWith("ORDER-1");
  });

  it("keeps the order when Smobilpay gives no clear answer", async () => {
    collect.mockRejectedValue(new Error("timeout"));
    expect(await start()).toEqual({ ok: true, orderId: "ORDER-1" });
    expect(cancelUnsentOrder).not.toHaveBeenCalled();
  });

  it("does not ask the customer to pay again if the database fails after the payment", async () => {
    saveProviderReference.mockRejectedValue(new Error("database down"));
    expect(await start()).toEqual({ ok: true, orderId: "ORDER-1" });
    expect(logError).toHaveBeenCalledOnce();
  });
});
