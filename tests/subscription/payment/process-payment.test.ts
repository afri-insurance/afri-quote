import { describe, expect, it, vi } from "vitest";

import type { ProviderPayment } from "@/server/subscription/payment/check-payment";
import {
  advanceSubscriptionPayment,
  notifySubscriptionPayment,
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
  createdAt: new Date("2026-12-21T10:00:00Z"),
};
const REVIEW: PaymentRecord = { ...PAYMENT, status: "REVIEW", reviewReason: "TOO_LONG" };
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
  return {
    store: {
      markPaid: vi.fn(async () => options.saved ?? true),
      markFailed: vi.fn(async () => options.saved ?? true),
      markForReview: vi.fn(async () => {}),
    },
    recoveryStore: {
      findPaymentById: vi.fn(async () => payment),
      markAlerted: vi.fn(async () => {}),
    },
    verify: vi.fn(async () => (options.provider === undefined ? SUCCESS : options.provider)),
    now: () => new Date(options.now ?? "2026-12-21T10:05:00Z"),
    sendTeamAlert: vi.fn(async () => true),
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
  it("alerts the team, then remembers it", async () => {
    const fake = createFake({ payment: REVIEW });
    await notifySubscriptionPayment(fake, "pay-1");
    expect(fake.sendTeamAlert).toHaveBeenCalledWith(REVIEW);
    expect(fake.recoveryStore.markAlerted).toHaveBeenCalledWith("pay-1");
  });

  it.each([
    ["already alerted", { ...REVIEW, alertedAt: new Date() }],
    ["still pending", PAYMENT],
    ["successful", { ...PAYMENT, status: "SUCCESS" as const }],
    ["unknown", null],
  ])("sends nothing for a payment that is %s", async (_label, payment) => {
    const fake = createFake({ payment });
    await notifySubscriptionPayment(fake, "pay-1");
    expect(fake.sendTeamAlert).not.toHaveBeenCalled();
  });

  it("keeps the alert for later when the alerts are turned off", async () => {
    const fake = createFake({ payment: REVIEW });
    fake.sendTeamAlert.mockResolvedValue(false);
    await notifySubscriptionPayment(fake, "pay-1");
    expect(fake.recoveryStore.markAlerted).not.toHaveBeenCalled();
  });

  it("tries again later when the email fails, without personal data in the logs", async () => {
    const fake = createFake({ payment: REVIEW });
    fake.sendTeamAlert.mockRejectedValue(new Error("refused for +237690123456"));
    await notifySubscriptionPayment(fake, "pay-1");
    expect(fake.recoveryStore.markAlerted).not.toHaveBeenCalled();
    expect(fake.logError).toHaveBeenCalledTimes(1);
    expect(fake.logError.mock.calls[0][0]).not.toContain("690123456");
  });
});
