import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  deleteMany: vi.fn(),
  create: vi.fn(),
  findFirst: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { travelQuote: db } }));

import {
  createQuoteSessionId,
  peekTravelQuoteSession,
} from "@/lib/server/travel-quote-cache";

const QUOTE = { context: {}, products: [{ name: "Standard", quote_code: "Q-1" }] };

describe("saved travel quotes", () => {
  beforeEach(() => vi.resetAllMocks());

  it("saves the quote under a long secret id", async () => {
    const id = await createQuoteSessionId(QUOTE);
    const saved = db.create.mock.calls[0]![0].data;

    expect(id).toMatch(/^[0-9a-f]{48}$/);
    expect(saved).toMatchObject({ id, response: QUOTE });
    expect(saved.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it("fails when the database is down, so that no payment can start", async () => {
    db.deleteMany.mockRejectedValue(new Error("database down"));
    await expect(createQuoteSessionId(QUOTE)).rejects.toThrow();
  });

  it("only reads quotes that have not expired", async () => {
    db.findFirst.mockResolvedValue({ response: QUOTE });

    expect(await peekTravelQuoteSession("abc")).toEqual(QUOTE);
    expect(db.findFirst.mock.calls[0]![0].where).toEqual({
      id: "abc",
      expiresAt: { gt: expect.any(Date) },
    });
  });

  it("returns null for an unknown quote", async () => {
    db.findFirst.mockResolvedValue(null);
    expect(await peekTravelQuoteSession("abc")).toBeNull();
  });
});