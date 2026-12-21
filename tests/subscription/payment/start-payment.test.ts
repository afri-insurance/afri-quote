import { describe, expect, it } from "vitest";

import {
  startPayment,
  type CollectRequest,
  type CollectResult,
  type NewPayment,
  type PayableSubscription,
} from "@/server/subscription/payment/start-payment";

const SIGNED: PayableSubscription = {
  productId: "hemle",
  status: "SIGNED",
  premiumAmount: 4500,
  policyholder: { firstName: "Awa", lastName: "Mballa", phone: "+237690123456" },
};

/** Subscription "sub-1" belongs to "owner". */
function createFake(options: {
  user?: { id: string; email: string | null } | null;
  subscription?: PayableSubscription;
  productOpen?: boolean;
  startFails?: boolean;
  collectResult?: CollectResult;
} = {}) {
  const started: NewPayment[] = [];
  const sent: CollectRequest[] = [];
  const references: [string, string, string][] = [];
  const cancelled: string[] = [];
  return {
    started,
    sent,
    references,
    cancelled,
    dependencies: {
      getSignedInUser: async () =>
        options.user === undefined ? { id: "owner", email: "awa@example.com" } : options.user,
      findSubscribableProduct: (productId: string) =>
        options.productOpen === false ? null : { id: productId },
      store: {
        findPayableSubscription: async (subscriptionId: string, userId: string) =>
          subscriptionId === "sub-1" && userId === "owner" ? (options.subscription ?? SIGNED) : null,
        startPayment: async (payment: NewPayment) => {
          if (options.startFails) return false;
          started.push(payment);
          return true;
        },
        saveProviderReference: async (paymentId: string, ptn: string, status: string) => {
          references.push([paymentId, ptn, status]);
        },
        cancelUnsentPayment: async (payment: { paymentId: string }) => {
          cancelled.push(payment.paymentId);
        },
      },
      collect: async (request: CollectRequest) => {
        sent.push(request);
        return options.collectResult ?? { kind: "SENT", ptn: "PTN-9", providerStatus: "PENDING" };
      },
      newPaymentId: () => "pay-1",
    },
  };
}

const pay = (fake: ReturnType<typeof createFake>, input = {}) =>
  startPayment(fake.dependencies, {
    subscriptionId: "sub-1",
    channel: "om",
    paymentPhone: "655 11 22 33",
    ...input,
  });

describe("startPayment", () => {
  it("asks the amount saved in the database and keeps the provider's reference", async () => {
    const fake = createFake();

    expect(await pay(fake)).toEqual({ ok: true });
    expect(fake.started).toEqual([
      {
        paymentId: "pay-1",
        subscriptionId: "sub-1",
        userId: "owner",
        channel: "om",
        amount: 4500,
        paymentPhone: "+237655112233",
      },
    ]);
    expect(fake.sent[0]).toMatchObject({
      reference: "pay-1",
      amount: 4500,
      paymentPhone: "+237655112233",
      customerPhone: "+237690123456",
      customerName: "Awa Mballa",
      customerEmail: "awa@example.com",
    });
    expect(fake.references).toEqual([["pay-1", "PTN-9", "PENDING"]]);
  });

  it("ignores an amount sent by the browser", async () => {
    const fake = createFake();
    await pay(fake, { amount: 1 });
    expect(fake.sent[0]?.amount).toBe(4500);
  });

  it("refuses a visitor who is not signed in", async () => {
    const fake = createFake({ user: null });
    expect(await pay(fake)).toEqual({ ok: false, error: "NOT_SIGNED_IN" });
    expect(fake.sent).toHaveLength(0);
  });

  it.each([
    ["someone else's subscription", { subscriptionId: "sub-2" }],
    ["an id that is not text", { subscriptionId: 7 }],
  ])("answers NOT_FOUND for %s", async (_label, input) => {
    expect(await pay(createFake(), input)).toEqual({ ok: false, error: "NOT_FOUND" });
  });

  it.each(["card", "OM", undefined])("refuses the channel %o", async (channel) => {
    expect(await pay(createFake(), { channel })).toEqual({ ok: false, error: "INVALID_CHANNEL" });
  });

  it.each(["123", "+33612345678", "755112233", undefined])(
    "refuses the phone %o",
    async (paymentPhone) => {
      expect(await pay(createFake(), { paymentPhone })).toEqual({
        ok: false,
        error: "INVALID_PHONE",
      });
    },
  );

  it("refuses a second payment while one is in progress", async () => {
    const fake = createFake({ subscription: { ...SIGNED, status: "PAYMENT_PENDING" } });
    expect(await pay(fake)).toEqual({ ok: false, error: "PAYMENT_IN_PROGRESS" });
    expect(fake.sent).toHaveLength(0);
  });

  it.each(["DRAFT", "DETAILS_COMPLETED", "PAID", "CONTRACT_ISSUED", "CANCELLED"] as const)(
    "refuses to pay a subscription in status %s",
    async (status) => {
      const fake = createFake({ subscription: { ...SIGNED, status } });
      expect(await pay(fake)).toEqual({ ok: false, error: "NOT_READY" });
    },
  );

  it("refuses a closed product", async () => {
    expect(await pay(createFake({ productOpen: false }))).toEqual({
      ok: false,
      error: "PRODUCT_UNAVAILABLE",
    });
  });

  it("refuses when the account has no email", async () => {
    expect(await pay(createFake({ user: { id: "owner", email: null } }))).toEqual({
      ok: false,
      error: "INVALID_DATA",
    });
  });

  it("sends nothing when the database refuses to start the payment", async () => {
    const fake = createFake({ startFails: true });
    expect(await pay(fake)).toEqual({ ok: false, error: "CONFLICT" });
    expect(fake.sent).toHaveLength(0);
  });

  it("cancels the payment when the request was never sent", async () => {
    const fake = createFake({ collectResult: { kind: "NOT_SENT" } });
    expect(await pay(fake)).toEqual({ ok: false, error: "PROVIDER_UNAVAILABLE" });
    expect(fake.cancelled).toEqual(["pay-1"]);
  });

  it("keeps the payment pending when the answer is unclear", async () => {
    const fake = createFake({ collectResult: { kind: "UNKNOWN" } });
    expect(await pay(fake)).toEqual({ ok: true });
    expect(fake.cancelled).toHaveLength(0);
    expect(fake.references).toHaveLength(0);
  });
});