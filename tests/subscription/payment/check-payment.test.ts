import { describe, expect, it } from "vitest";

import {
  checkPayment,
  type OpenPayment,
  type PaymentCheckState,
  type ProviderPayment,
} from "@/server/subscription/payment/check-payment";

const CREATED_AT = new Date("2026-12-21T10:00:00Z");
const ONE_MINUTE_LATER = new Date("2026-12-21T10:01:00Z");
const ONE_HOUR_LATER = new Date("2026-12-21T11:00:00Z");

const OPEN: OpenPayment = {
  paymentId: "pay-1",
  status: "PENDING",
  amount: 4500,
  ptn: "PTN-9",
  createdAt: CREATED_AT,
};

const WAITING: PaymentCheckState = { subscriptionStatus: "PAYMENT_PENDING", openPayment: OPEN };

const PAID_BY_PROVIDER: ProviderPayment = {
  status: "SUCCESS",
  amount: 4500,
  reference: "pay-1",
  ptn: "PTN-9",
};

/** Subscription "sub-1" belongs to "owner". */
function createFake(options: {
  userId?: string | null;
  state?: PaymentCheckState;
  provider?: ProviderPayment | null;
  markSucceeds?: boolean;
  now?: Date;
} = {}) {
  const queries: { ptn: string | null; reference: string }[] = [];
  const paid: unknown[] = [];
  const failed: unknown[] = [];
  const reviews: unknown[] = [];
  return {
    queries,
    paid,
    failed,
    reviews,
    dependencies: {
      getSignedInUserId: async () => (options.userId === undefined ? "owner" : options.userId),
      store: {
        findPaymentCheckState: async (subscriptionId: string, userId: string) =>
          subscriptionId === "sub-1" && userId === "owner" ? (options.state ?? WAITING) : null,
        markPaid: async (payment: unknown) => {
          paid.push(payment);
          return options.markSucceeds ?? true;
        },
        markFailed: async (payment: unknown) => {
          failed.push(payment);
          return options.markSucceeds ?? true;
        },
        markForReview: async (payment: unknown) => {
          reviews.push(payment);
        },
      },
      verify: async (query: { ptn: string | null; reference: string }) => {
        queries.push(query);
        return options.provider === undefined ? PAID_BY_PROVIDER : options.provider;
      },
      now: () => options.now ?? ONE_MINUTE_LATER,
    },
  };
}

const check = (fake: ReturnType<typeof createFake>, subscriptionId: unknown = "sub-1") =>
  checkPayment(fake.dependencies, { subscriptionId });

describe("checkPayment", () => {
  it("marks the subscription paid when Smobilpay confirms our payment", async () => {
    const fake = createFake();

    expect(await check(fake)).toEqual({ ok: true, state: "PAID" });
    expect(fake.queries).toEqual([{ ptn: "PTN-9", reference: "pay-1" }]);
    expect(fake.paid).toEqual([
      { paymentId: "pay-1", subscriptionId: "sub-1", ptn: "PTN-9", providerStatus: "SUCCESS" },
    ]);
  });

  it("keeps the provider's reference when we did not have it yet", async () => {
    const fake = createFake({ state: { ...WAITING, openPayment: { ...OPEN, ptn: null } } });

    await check(fake);
    expect(fake.queries).toEqual([{ ptn: null, reference: "pay-1" }]);
    expect(fake.paid[0]).toMatchObject({ ptn: "PTN-9" });
  });

  it("refuses a visitor who is not signed in", async () => {
    const fake = createFake({ userId: null });
    expect(await check(fake)).toEqual({ ok: false, error: "NOT_SIGNED_IN" });
    expect(fake.queries).toHaveLength(0);
  });

  it.each([
    ["someone else's subscription", "sub-2"],
    ["an id that is not text", 7],
    ["an empty id", ""],
  ])("answers NOT_FOUND for %s", async (_label, subscriptionId) => {
    expect(await check(createFake(), subscriptionId)).toEqual({ ok: false, error: "NOT_FOUND" });
  });

  it.each(["PAID", "CONTRACT_ISSUED"] as const)(
    "answers PAID without asking Smobilpay for a subscription in status %s",
    async (subscriptionStatus) => {
      const fake = createFake({ state: { subscriptionStatus, openPayment: null } });
      expect(await check(fake)).toEqual({ ok: true, state: "PAID" });
      expect(fake.queries).toHaveLength(0);
    },
  );

  it("answers NOT_STARTED when no payment is open", async () => {
    const fake = createFake({ state: { subscriptionStatus: "SIGNED", openPayment: null } });
    expect(await check(fake)).toEqual({ ok: true, state: "NOT_STARTED" });
    expect(fake.queries).toHaveLength(0);
  });

  it("does not decide anything for a payment a person must check", async () => {
    const fake = createFake({
      state: { ...WAITING, openPayment: { ...OPEN, status: "REVIEW" } },
    });
    expect(await check(fake)).toEqual({ ok: true, state: "REVIEW" });
    expect(fake.queries).toHaveLength(0);
    expect(fake.paid).toHaveLength(0);
  });

  it("marks the payment failed when Smobilpay says so", async () => {
    const fake = createFake({
      provider: { ...PAID_BY_PROVIDER, status: "ERRORED", errorCode: 703108 },
    });

    expect(await check(fake)).toEqual({ ok: true, state: "FAILED", errorCode: 703108 });
    expect(fake.failed).toEqual([
      { paymentId: "pay-1", subscriptionId: "sub-1", providerStatus: "ERRORED" },
    ]);
    expect(fake.paid).toHaveLength(0);
  });

  it.each([undefined, null, 0, "", "text"])(
    "gives no reason when Smobilpay sends the error code %o",
    async (errorCode) => {
      const fake = createFake({ provider: { ...PAID_BY_PROVIDER, status: "ERRORED", errorCode } });
      expect(await check(fake)).toEqual({ ok: true, state: "FAILED", errorCode: null });
    },
  );

  it("never takes an error code alone for a failure", async () => {
    const fake = createFake({
      provider: { ...PAID_BY_PROVIDER, status: "PENDING", errorCode: 703108 },
    });
    expect(await check(fake)).toEqual({ ok: true, state: "PENDING" });
    expect(fake.failed).toHaveLength(0);
  });

  it("keeps waiting while Smobilpay has no final answer", async () => {
    const fake = createFake({ provider: { ...PAID_BY_PROVIDER, status: "PENDING" } });
    expect(await check(fake)).toEqual({ ok: true, state: "PENDING" });
    expect(fake.paid).toHaveLength(0);
    expect(fake.failed).toHaveLength(0);
    expect(fake.reviews).toHaveLength(0);
  });

  it("keeps waiting when Smobilpay cannot be reached", async () => {
    const fake = createFake({ provider: null });
    expect(await check(fake)).toEqual({ ok: true, state: "PENDING" });
    expect(fake.paid).toHaveLength(0);
  });

  it("sends the payment to a person when the amount paid is too low", async () => {
    const fake = createFake({ provider: { ...PAID_BY_PROVIDER, amount: 100 } });

    expect(await check(fake)).toEqual({ ok: true, state: "REVIEW" });
    expect(fake.reviews).toEqual([
      { paymentId: "pay-1", reason: "AMOUNT_MISMATCH", providerStatus: "SUCCESS" },
    ]);
    expect(fake.paid).toHaveLength(0);
  });

  it("sends the payment to a person when the reference is not ours", async () => {
    const fake = createFake({ provider: { ...PAID_BY_PROVIDER, reference: "pay-2" } });

    expect(await check(fake)).toEqual({ ok: true, state: "REVIEW" });
    expect(fake.reviews[0]).toMatchObject({ reason: "REFERENCE_MISMATCH" });
    expect(fake.paid).toHaveLength(0);
  });

  it("sends the payment to a person after 30 minutes without an answer", async () => {
    const fake = createFake({ provider: null, now: ONE_HOUR_LATER });

    expect(await check(fake)).toEqual({ ok: true, state: "REVIEW" });
    expect(fake.reviews).toEqual([
      { paymentId: "pay-1", reason: "TOO_LONG", providerStatus: null },
    ]);
  });

  it("never treats an unknown Smobilpay status as paid", async () => {
    const fake = createFake({ provider: { ...PAID_BY_PROVIDER, status: "success" } });
    expect(await check(fake)).toEqual({ ok: true, state: "PENDING" });
    expect(fake.paid).toHaveLength(0);
  });

  it.each([
    ["paid", PAID_BY_PROVIDER],
    ["failed", { ...PAID_BY_PROVIDER, status: "ERRORED" }],
  ])("answers PENDING when the %s payment could not be saved", async (_label, provider) => {
    const fake = createFake({ provider, markSucceeds: false });
    expect(await check(fake)).toEqual({ ok: true, state: "PENDING" });
  });
});
