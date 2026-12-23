import { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  create: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { travelOrder: db } }));

import { prismaTravelOrderStore } from "@/server/travel/prisma-travel-order-store";
import type { NewTravelOrder } from "@/server/travel/start-travel-payment";

const ORDER: NewTravelOrder = {
  id: "ORDER-1",
  quoteCode: "Q-1",
  planName: "Standard",
  destination: "Europe",
  amount: 8805,
  channel: "om",
  paymentPhone: "237690000000",
  subscriptionRequest: {
    subscription_country: "Cameroon",
    language_code: "fr",
    agent_scope: "",
    quote_code: "Q-1",
    policy_holder: [],
    beneficiaries: [],
    consents: [],
    payment: { type: "MANAGED_BY_PARTNER" },
    addons: [],
  },
};

describe("travel orders in the database", () => {
  beforeEach(() => vi.resetAllMocks());

  it("saves the whole order", async () => {
    expect(await prismaTravelOrderStore.createOrder(ORDER)).toBe("CREATED");
    expect(db.create.mock.calls[0]![0].data).toEqual(ORDER);
  });

  it("tells a quote already ordered from a number already used", async () => {
    db.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("duplicate", {
        code: "P2002",
        clientVersion: "test",
      }),
    );
    db.findFirst.mockResolvedValueOnce({ id: "OTHER" });
    expect(await prismaTravelOrderStore.createOrder(ORDER)).toBe("ALREADY_ORDERED");
    db.findFirst.mockResolvedValueOnce(null);
    expect(await prismaTravelOrderStore.createOrder(ORDER)).toBe("ID_TAKEN");
  });

  it("fails when the database is down, so that nobody is charged", async () => {
    db.create.mockRejectedValue(new Error("database down"));
    await expect(prismaTravelOrderStore.createOrder(ORDER)).rejects.toThrow();
  });

  it("never replaces a Smobilpay reference already saved", async () => {
    await prismaTravelOrderStore.saveProviderReference("ORDER-1", "PTN-1", "PENDING");
    expect(db.updateMany).toHaveBeenCalledWith({
      where: { id: "ORDER-1", ptn: null },
      data: { ptn: "PTN-1", providerStatus: "PENDING" },
    });
  });

  it("only cancels an order that is waiting and was never sent", async () => {
    await prismaTravelOrderStore.cancelUnsentOrder("ORDER-1");
    expect(db.updateMany).toHaveBeenCalledWith({
      where: { id: "ORDER-1", status: "PAYMENT_PENDING", ptn: null },
      data: { status: "PAYMENT_FAILED", providerStatus: "NOT_SENT" },
    });
  });
});
