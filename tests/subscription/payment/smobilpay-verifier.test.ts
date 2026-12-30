import { expect, it, vi } from "vitest";

const verifyTx = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("@/services/smobilpay.service", () => ({ smobilpayService: { verifyTx } }));

import { verifyWithSmobilpay } from "@/server/subscription/payment/smobilpay-verifier";

it("reads the error code of our transaction, and nothing about the customer", async () => {
  verifyTx.mockResolvedValue([
    {
      ptn: "PTN-1",
      trid: "pay-1",
      status: "ERRORED",
      priceLocalCur: 4500,
      errorCode: 703108,
      serviceNumber: "237690000000",
    },
  ]);
  expect(await verifyWithSmobilpay({ ptn: "PTN-1", reference: "pay-1" })).toEqual({
    status: "ERRORED",
    amount: 4500,
    reference: "pay-1",
    ptn: "PTN-1",
    errorCode: 703108,
  });
});
