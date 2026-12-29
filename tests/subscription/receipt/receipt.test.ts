import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), findFirst: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ getServerSession: mocks.session }));
vi.mock("@/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/prisma", () => ({
  prisma: { subscriptionPayment: { findFirst: mocks.findFirst } },
}));

import { GET } from "@/app/(website)/souscription/[subscriptionId]/recu/route";
import { buildReceipt } from "@/server/subscription/receipt/build-receipt";
import { toPdfText } from "@/server/subscription/receipt/pdf-text";
import { statusIdOf } from "@/server/subscription/statuses";

import { PAID_SUBSCRIPTION } from "./fixtures";

afterEach(() => {
  vi.resetAllMocks();
});

describe("buildReceipt", () => {
  it("prepares what is printed", () => {
    const receipt = buildReceipt(PAID_SUBSCRIPTION);
    expect(receipt).toMatchObject({
      reference: "sub-1",
      date: "25/12/2026 00:30",
      productName: "Afri Hemlé",
      paymentMethod: "Orange Money",
      ptn: "PTN-9",
    });
    expect(receipt.amount.replace(/\s/g, " ")).toBe("45 000 FCFA");
    expect(receipt.persons.map((person) => [person.roleLabel, person.fullName])).toEqual([
      ["Assuré principal", "Éloïse Essai"],
      ["Enfant", "Paul Essai"],
    ]);
    expect(receipt.contractLines).toEqual([
      { label: "Date d'effet", value: "25/12/2026" },
      { label: "Fin du délai de carence", value: "25/03/2027" },
    ]);
  });

  it("names MTN payments and accepts a missing Smobilpay reference", () => {
    expect(buildReceipt({ ...PAID_SUBSCRIPTION, channel: "momo", ptn: null })).toMatchObject({
      paymentMethod: "MTN Mobile Money",
      ptn: "non communiquée",
    });
  });

  it("refuses a subscription without a policyholder", () => {
    expect(() => buildReceipt({ ...PAID_SUBSCRIPTION, persons: [] })).toThrow();
  });
});

describe("toPdfText", () => {
  it("keeps French letters", () => {
    expect(toPdfText("Éloïse N’Guéma, Œuvre à 45\u202f000 €")).toBe(
      "Éloïse N’Guéma, Œuvre à 45\u00a0000 €",
    );
    expect(toPdfText("e\u0301")).toBe("é");
  });

  it("never prints a wrong letter", () => {
    expect(toPdfText("Ŋgɔnɔ Ɓɛkǎ")).toBe("Ngono Beka");
    expect(toPdfText("李")).toBe("?");
  });
});

describe("receipt route", () => {
  function download(subscriptionId = "sub-1") {
    return GET(new Request("http://localhost/souscription/sub-1/recu"), {
      params: Promise.resolve({ subscriptionId }),
    });
  }

  it("asks a visitor to sign in", async () => {
    mocks.session.mockResolvedValue(null);
    const response = await download();
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "http://localhost/auth/signin?callbackUrl=%2Fsouscription%2Fsub-1%2Fpaiement",
    );
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("only looks for a paid subscription of the signed-in customer", async () => {
    mocks.session.mockResolvedValue({ user: { id: "user-1" } });
    mocks.findFirst.mockResolvedValue(null);
    expect((await download()).status).toBe(404);
    expect(mocks.findFirst.mock.calls[0][0].where).toEqual({
      subscriptionId: "sub-1",
      status: "SUCCESS",
      subscription: {
        userId: "user-1",
        statusId: { in: [statusIdOf("PAID"), statusIdOf("CONTRACT_ISSUED")] },
      },
    });
  });

  it("does not search with an id that is too long", async () => {
    mocks.session.mockResolvedValue({ user: { id: "user-1" } });
    expect((await download("x".repeat(192))).status).toBe(404);
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("gives the owner a PDF that no shared cache keeps", async () => {
    mocks.session.mockResolvedValue({ user: { id: "user-1" } });
    const { persons, selection, customerEmail, productId, paidAt, ...payment } =
      PAID_SUBSCRIPTION;
    mocks.findFirst.mockResolvedValue({
      ...payment,
      createdAt: paidAt,
      completedAt: paidAt,
      subscription: {
        productId,
        quoteSelection: selection,
        user: { email: customerEmail },
        persons: persons.map((person) => ({ ...person, birthDate: new Date(person.birthDate) })),
      },
    });
    const response = await download();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain("attachment");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const pdf = Buffer.from(await response.arrayBuffer());
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
