import { describe, expect, it, vi } from "vitest";

import type { ProviderPayment } from "@/server/subscription/payment/check-payment";
import {
  advanceSubscriptionPayment,
  notifySubscriptionPayment,
  type PaymentEmailField,
  type PaymentRecord,
} from "@/server/subscription/payment/process-payment";

const PAYMENT: PaymentRecord = {
  paymentId: "pay-1",
  subscriptionId: "sub-1",
  subscriptionStatus: "PAYMENT_PENDING",
  status: "PENDING",
  amount: 4500,
  channel: "om",
  paymentPhone: "+237690123456",
  ptn: "PTN-9",
  reviewReason: null,
  alertedAt: null,
  customerNotifiedAt: null,
  staffNotifiedAt: null,
  createdAt: new Date("2026-12-21T10:00:00Z"),
};
const REVIEW: PaymentRecord = { ...PAYMENT, status: "REVIEW", reviewReason: "TOO_LONG" };
const PAID: PaymentRecord = { ...PAYMENT, status: "SUCCESS", subscriptionStatus: "PAID" };
const SUCCESS: ProviderPayment = {
  status: "SUCCESS",
  amount: 4500,
  reference: "pay-1",
  ptn: "PTN-9",
};

function createFake(options: {
  payment?: PaymentRecord | null;
  provider?: ProviderPayment | null;
  saved?: boolean;
  now?: string;
} = {}) {
  const payment = options.payment === undefined ? PAYMENT : options.payment;
  /** The emails remembered as sent. */
  const sent: PaymentEmailField[] = [];
  return {
    sent,
    store: {
      markPaid: vi.fn(async () => options.saved ?? true),
      markFailed: vi.fn(async () => options.saved ?? true),
      markForReview: vi.fn(async () => {}),
    },
    recoveryStore: {
      findPaymentById: vi.fn(async () => payment),
      sendOnce: async (
        _paymentId: string,
        field: PaymentEmailField,
        send: () => Promise<boolean>,
      ) => {
        if (await send()) sent.push(field);
      },
    },
    verify: vi.fn(async () => (options.provider === undefined ? SUCCESS : options.provider)),
    now: () => new Date(options.now ?? "2026-12-21T10:05:00Z"),
    sendTeamAlert: vi.fn(async () => true),
    sendCustomerConfirmation: vi.fn(async () => true),
    sendStaffNotification: vi.fn(async () => true),
    describeError: () => "EAUTH",
    logError: vi.fn(),
  };
}

describe("advanceSubscriptionPayment", () => {
  it("marks the payment paid without a signed-in customer", async () => {
    const fake = createFake();
    expect(await advanceSubscriptionPayment(fake, "pay-1")).toBe("PAID");
    expect(fake.verify).toHaveBeenCalledWith({ ptn: "PTN-9", reference: "pay-1" });
    expect(fake.store.markPaid).toHaveBeenCalledWith({
      paymentId: "pay-1",
      subscriptionId: "sub-1",
      ptn: "PTN-9",
      providerStatus: "SUCCESS",
    });
  });

  it("marks the payment failed when Smobilpay says so", async () => {
    const fake = createFake({ provider: { ...SUCCESS, status: "ERRORED" } });
    expect(await advanceSubscriptionPayment(fake, "pay-1")).toBe("FAILED");
    expect(fake.store.markPaid).not.toHaveBeenCalled();
  });

  it("never treats an unknown status as paid", async () => {
    const fake = createFake({ provider: { ...SUCCESS, status: "SOMETHING_NEW" } });
    expect(await advanceSubscriptionPayment(fake, "pay-1")).toBe("PENDING");
    expect(fake.store.markPaid).not.toHaveBeenCalled();
  });

  it("sends the payment to a person after 30 minutes without an answer", async () => {
    const fake = createFake({ provider: null, now: "2026-12-21T10:30:00Z" });
    expect(await advanceSubscriptionPayment(fake, "pay-1")).toBe("REVIEW");
    expect(fake.store.markForReview).toHaveBeenCalledWith({
      paymentId: "pay-1",
      reason: "TOO_LONG",
      providerStatus: null,
    });
  });

  it("does not claim anything when the customer's page was faster", async () => {
    const fake = createFake({ saved: false });
    expect(await advanceSubscriptionPayment(fake, "pay-1")).toBe("PENDING");
  });

  it.each([
    ["an unknown payment", null],
    ["a payment a person must check", REVIEW],
    ["a finished payment", { ...PAYMENT, status: "SUCCESS" as const }],
    ["a subscription no longer waiting", { ...PAYMENT, subscriptionStatus: "SIGNED" as const }],
  ])("does not ask Smobilpay about %s", async (_label, payment) => {
    const fake = createFake({ payment });
    expect(await advanceSubscriptionPayment(fake, "pay-1")).toBeNull();
    expect(fake.verify).not.toHaveBeenCalled();
  });
});

describe("notifySubscriptionPayment", () => {
  it("only alerts the team about a payment to check", async () => {
    const fake = createFake({ payment: REVIEW });
    await notifySubscriptionPayment(fake, "pay-1");
    expect(fake.sendTeamAlert).toHaveBeenCalledWith(REVIEW);
    expect(fake.sent).toEqual(["alertedAt"]);
  });

  it("writes to the customer and to the staff when the subscription is paid", async () => {
    const fake = createFake({ payment: PAID });
    await notifySubscriptionPayment(fake, "pay-1");
    expect(fake.sendCustomerConfirmation).toHaveBeenCalledWith(PAID);
    expect(fake.sendStaffNotification).toHaveBeenCalledWith(PAID);
    expect(fake.sent).toEqual(["customerNotifiedAt", "staffNotifiedAt"]);
  });

  it("sends only the email that is missing", async () => {
    const fake = createFake({ payment: { ...PAID, customerNotifiedAt: new Date() } });
    await notifySubscriptionPayment(fake, "pay-1");
    expect(fake.sendCustomerConfirmation).not.toHaveBeenCalled();
    expect(fake.sent).toEqual(["staffNotifiedAt"]);
  });

  it.each([
    ["already alerted", { ...REVIEW, alertedAt: new Date() }],
    ["still pending", PAYMENT],
    ["failed", { ...PAYMENT, status: "FAILED" as const, subscriptionStatus: "SIGNED" as const }],
    ["paid and already announced", { ...PAID, customerNotifiedAt: new Date(), staffNotifiedAt: new Date() }],
    ["paid, with its contract already issued", { ...PAID, subscriptionStatus: "CONTRACT_ISSUED" as const }],
    ["unknown", null],
  ])("sends nothing for a payment that is %s", async (_label, payment) => {
    const fake = createFake({ payment });
    await notifySubscriptionPayment(fake, "pay-1");
    expect(fake.sendTeamAlert).not.toHaveBeenCalled();
    expect(fake.sendCustomerConfirmation).not.toHaveBeenCalled();
    expect(fake.sendStaffNotification).not.toHaveBeenCalled();
  });

  it("keeps the staff emails for later when there is no mailbox", async () => {
    const paid = createFake({ payment: PAID });
    paid.sendStaffNotification.mockResolvedValue(false);
    await notifySubscriptionPayment(paid, "pay-1");
    expect(paid.sent).toEqual(["customerNotifiedAt"]);

    const review = createFake({ payment: REVIEW });
    review.sendTeamAlert.mockResolvedValue(false);
    await notifySubscriptionPayment(review, "pay-1");
    expect(review.sent).toEqual([]);
  });

  it("still tells the staff when the customer email fails, without personal data in the logs", async () => {
    const fake = createFake({ payment: PAID });
    fake.sendCustomerConfirmation.mockRejectedValue(new Error("refused for a@b.cm"));
    await notifySubscriptionPayment(fake, "pay-1");
    expect(fake.sent).toEqual(["staffNotifiedAt"]);
    expect(fake.logError.mock.calls).toEqual([
      ["[subscription] Payment pay-1: the customer email was not sent. EAUTH"],
    ]);
  });
});
