import { describe, expect, it, vi } from "vitest";

import type { PaymentRecord } from "@/server/subscription/payment/process-payment";
import { buildReviewAlert, sendReviewAlert } from "@/server/subscription/payment/review-alert";

const PAYMENT: PaymentRecord = {
  paymentId: "pay-1",
  subscriptionId: "sub-1",
  subscriptionStatus: "PAYMENT_PENDING",
  status: "REVIEW",
  amount: 4500,
  channel: "momo",
  paymentPhone: "+237670123456",
  ptn: null,
  reviewReason: "TOO_LONG",
  alertedAt: null,
  customerNotifiedAt: null,
  staffNotifiedAt: null,
  createdAt: new Date("2026-12-21T10:00:00Z"),
};

describe("buildReviewAlert", () => {
  it.each([
    ["TOO_LONG", "30 minutes"],
    ["AMOUNT_MISMATCH", "inférieur"],
    ["REFERENCE_MISMATCH", "autre référence"],
    ["SOMETHING_ELSE", "demande une vérification"],
    [null, "demande une vérification"],
  ])("explains the reason %s", (reviewReason, expected) => {
    expect(buildReviewAlert({ ...PAYMENT, reviewReason }).text).toContain(expected);
  });

  it("gives what is needed to find the payment", () => {
    const { subject, text } = buildReviewAlert(PAYMENT);
    expect(subject).toContain("pay-1");
    for (const detail of ["sub-1", "4500 FCFA", "MTN Mobile Money", "+237670123456", "aucune"]) {
      expect(text).toContain(detail);
    }
  });
});

describe("sendReviewAlert", () => {
  it("sends the alert to the staff mailbox", async () => {
    const sendMail = vi.fn(async () => {});
    const sent = await sendReviewAlert({ to: "staff@example.com", sendMail, log: vi.fn() }, PAYMENT);
    expect(sent).toBe(true);
    expect(sendMail).toHaveBeenCalledWith({
      to: "staff@example.com",
      ...buildReviewAlert(PAYMENT),
    });
  });

  it("sends nothing without an address, and logs no personal data", async () => {
    const sendMail = vi.fn(async () => {});
    const log = vi.fn();
    expect(await sendReviewAlert({ to: null, sendMail, log }, PAYMENT)).toBe(false);
    expect(sendMail).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain("pay-1");
    expect(log.mock.calls[0][0]).not.toContain("670123456");
  });
});
