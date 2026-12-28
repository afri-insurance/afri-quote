import { existsSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), findFirst: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ getServerSession: mocks.session }));
vi.mock("@/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/prisma", () => ({
  prisma: { subscription: { findFirst: mocks.findFirst } },
}));

import { GET } from "@/app/(website)/souscription/[subscriptionId]/proposition/route";
import type { SubscriptionPageData } from "@/server/subscription/load-subscription-page";
import { HEMLE } from "@/server/subscription/products/hemle";
import { buildContractProposal } from "@/server/subscription/proposal/build-contract-proposal";
import { renderContractProposal } from "@/server/subscription/proposal/render-contract-proposal";
import { statusIdOf } from "@/server/subscription/statuses";

/** Invented data. */
const SUBSCRIPTION: SubscriptionPageData = {
  id: "sub-1",
  productId: "hemle",
  selection: { formula: "CAPI", option: "CONFORT", withChild: true },
  premiumAmount: 11_500,
  status: "DETAILS_COMPLETED",
  persons: [
    {
      role: "CHILD",
      firstName: "Paul",
      lastName: "Essai",
      birthDate: "2010-02-03",
      birthPlace: "Douala",
      phone: null,
      idDocumentNumber: null,
    },
    {
      role: "POLICYHOLDER",
      firstName: "Éloïse",
      lastName: "Essai",
      birthDate: "1990-05-12",
      birthPlace: "Douala",
      phone: "+237690000002",
      idDocumentNumber: "CNI123",
    },
  ],
  beneficiaries: [],
};
// 00:30 the next day in Douala.
const TODAY = new Date("2026-12-24T23:30:00Z");
const plain = (text: string) => text.replace(/\s/g, " ");

function build(overrides: Partial<SubscriptionPageData> = {}, product = HEMLE) {
  return buildContractProposal({ ...SUBSCRIPTION, ...overrides }, product, TODAY);
}

function proposalOf(result: ReturnType<typeof build>) {
  if (!result.ok) throw new Error(result.error);
  return result.proposal;
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("buildContractProposal", () => {
  it("prints the insured persons, the guarantees and the premium", () => {
    const proposal = proposalOf(build());
    expect(proposal.general).toContainEqual({ label: "Date d'édition", value: "25/12/2026" });
    expect(proposal.insured.map((person) => person.fullName)).toEqual([
      "Éloïse Essai",
      "Paul Essai",
    ]);
    expect(
      proposal.guarantees.map((row) => [plain(row.capital), row.deductible, plain(row.premium)]),
    ).toEqual([
      ["1 000 000 FCFA par assuré", "À préciser", "9 000 FCFA"],
      ["500 000 FCFA par assuré", "À préciser", "2 500 FCFA"],
    ]);
    expect(proposal.premiumLines.map((line) => plain(line.value))).toEqual([
      "9 000 FCFA",
      "2 500 FCFA",
    ]);
    expect(plain(proposal.total)).toBe("11 500 FCFA");
  });

  it("says that it is not the final contract", () => {
    expect(proposalOf(build()).legalNotices.join(" ")).toContain("sous réserve");
  });

  it("refuses lines that do not add up to the premium to pay", () => {
    expect(build({ premiumAmount: 11_000 })).toEqual({ ok: false, error: "PREMIUM_MISMATCH" });
  });

  it("refuses a subscription that is not ready to sign", () => {
    expect(build({ status: "DRAFT" })).toEqual({ ok: false, error: "NOT_READY" });
  });

  it("lets each product choose its sections, down to the PDF", async () => {
    const product = {
      ...HEMLE,
      contractProposal: { ...HEMLE.contractProposal, sections: ["LEGAL", "PREMIUM"] as const },
    };
    const proposal = proposalOf(build({}, product));
    expect(proposal.sections).toEqual(["LEGAL", "PREMIUM"]);
    const short = await renderContractProposal(proposal);
    const full = await renderContractProposal(proposalOf(build()));
    expect(short.length).toBeLessThan(full.length);
  });
});

describe("general terms", () => {
  it("point to a file that exists", () => {
    expect(existsSync(path.join(process.cwd(), "public", HEMLE.generalTerms.url))).toBe(true);
  });
});

describe("contract proposal route", () => {
  function open(subscriptionId = "sub-1") {
    return GET(new Request("http://localhost/souscription/sub-1/proposition"), {
      params: Promise.resolve({ subscriptionId }),
    });
  }
  const row = (status: "DETAILS_COMPLETED" | "SIGNED") => ({
    id: SUBSCRIPTION.id,
    productId: SUBSCRIPTION.productId,
    quoteSelection: SUBSCRIPTION.selection,
    premiumAmount: SUBSCRIPTION.premiumAmount,
    statusId: statusIdOf(status),
    persons: SUBSCRIPTION.persons.map((person) => ({
      ...person,
      birthDate: new Date(person.birthDate),
    })),
    beneficiaries: SUBSCRIPTION.beneficiaries,
  });

  it("asks a visitor to sign in", async () => {
    mocks.session.mockResolvedValue(null);
    const response = await open();
    expect(response.headers.get("location")).toBe(
      "http://localhost/auth/signin?callbackUrl=%2Fsouscription%2Fsub-1%2Fsignature",
    );
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("only looks for a subscription of the signed-in customer", async () => {
    mocks.session.mockResolvedValue({ user: { id: "user-1" } });
    mocks.findFirst.mockResolvedValue(null);
    expect((await open()).status).toBe(404);
    expect(mocks.findFirst.mock.calls[0][0].where).toEqual({ id: "sub-1", userId: "user-1" });
  });

  it("gives nothing once the request is signed", async () => {
    mocks.session.mockResolvedValue({ user: { id: "user-1" } });
    mocks.findFirst.mockResolvedValue(row("SIGNED"));
    expect((await open()).status).toBe(404);
  });

  it("opens a PDF that no shared cache keeps", async () => {
    mocks.session.mockResolvedValue({ user: { id: "user-1" } });
    mocks.findFirst.mockResolvedValue(row("DETAILS_COMPLETED"));
    const response = await open();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toContain("inline");
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const pdf = Buffer.from(await response.arrayBuffer());
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  });
});
