import { describe, expect, it } from "vitest";

import {
  failedPaymentMessage,
  initialPaymentState,
  mayAlreadyBePaying,
  PAYMENT_CHANNEL_OPTIONS,
  shouldKeepChecking,
  startPaymentErrorMessage,
} from "@/lib/subscription/payment-view";
import { PAYMENT_CHANNELS } from "@/server/subscription/payment/payment-rules";

describe("PAYMENT_CHANNEL_OPTIONS", () => {
  it("offers exactly the channels accepted by the server", () => {
    expect(PAYMENT_CHANNEL_OPTIONS.map((option) => option.value)).toEqual([...PAYMENT_CHANNELS]);
  });
});

describe("initialPaymentState", () => {
  it.each([
    ["SIGNED", "NOT_STARTED"],
    ["PAYMENT_PENDING", "PENDING"],
    ["PAID", "PAID"],
    ["CONTRACT_ISSUED", "PAID"],
    ["DRAFT", null],
    ["DETAILS_COMPLETED", null],
    ["CANCELLED", null],
  ] as const)("opens a %s subscription as %s", (status, expected) => {
    expect(initialPaymentState(status)).toBe(expected);
  });
});

describe("shouldKeepChecking", () => {
  it("keeps asking without an answer or while the payment is pending", () => {
    expect(shouldKeepChecking(undefined)).toBe(true);
    expect(shouldKeepChecking({ ok: true, state: "PENDING" })).toBe(true);
  });

  it.each(["NOT_STARTED", "PAID", "REVIEW"] as const)("stops on %s", (state) => {
    expect(shouldKeepChecking({ ok: true, state })).toBe(false);
  });

  it("stops on FAILED", () => {
    expect(shouldKeepChecking({ ok: true, state: "FAILED", errorCode: 703108 })).toBe(false);
  });

  it.each(["NOT_SIGNED_IN", "NOT_FOUND"] as const)("stops on the error %s", (error) => {
    expect(shouldKeepChecking({ ok: false, error })).toBe(false);
  });
});

describe("mayAlreadyBePaying", () => {
  it.each(["PAYMENT_IN_PROGRESS", "CONFLICT"] as const)(
    "follows the payment instead of offering to pay again on %s",
    (error) => {
      expect(mayAlreadyBePaying(error)).toBe(true);
    },
  );

  it.each(["PROVIDER_UNAVAILABLE", "INVALID_PHONE", "NOT_READY"] as const)(
    "does not follow anything on %s",
    (error) => {
      expect(mayAlreadyBePaying(error)).toBe(false);
    },
  );
});

describe("failedPaymentMessage", () => {
  it.each([
    [703108, "Le compte émetteur n'a pas suffisamment de fonds pour cette transaction."],
    [703202, "Le client a refusé ou rejeté le paiement."],
  ])("gives the operator's reason for the code %d", (code, reason) => {
    expect(failedPaymentMessage(code)).toContain(reason);
    expect(failedPaymentMessage(code)).toMatch(/ Vous pouvez réessayer\.$/);
  });

  it.each([null, 999999])("stays general for the code %o", (code) => {
    expect(failedPaymentMessage(code)).toBe("Le paiement n'a pas abouti. Vous pouvez réessayer.");
  });
});

describe("startPaymentErrorMessage", () => {
  it.each([
    ["INVALID_CHANNEL", "Orange Money"],
    ["INVALID_PHONE", "numéro"],
    ["PRODUCT_UNAVAILABLE", "fermée"],
    ["PROVIDER_UNAVAILABLE", "rien n'a été débité"],
    ["NOT_FOUND", "Une erreur est survenue"],
  ] as const)("explains %s", (error, expected) => {
    expect(startPaymentErrorMessage(error)).toContain(expected);
  });
});
