import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ load: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({
  getServerSession: async () => ({ user: { id: "user-1" } }),
}));
vi.mock("@/auth", () => ({ authOptions: {} }));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  redirect: vi.fn(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/actions/subscription.actions", () => ({}));
vi.mock("@/server/subscription/load-subscription-page", () => ({
  loadOwnedSubscription: mocks.load,
}));

import SubscriptionPage from "@/app/(website)/souscription/[subscriptionId]/page";
import SignaturePage from "@/app/(website)/souscription/[subscriptionId]/signature/page";

/** 40 today, whatever the day of the test. */
const BIRTH_DATE = `${new Date().getUTCFullYear() - 41}-12-31`;
const isLastDay = new Date().toISOString().slice(5, 10) === "12-31";
const AGE = isLastDay ? 41 : 40;

/** Invented data. */
const person = (role: string, firstName: string, birthDate: string) => ({
  role,
  firstName,
  lastName: "Essai",
  birthDate,
  birthPlace: "Douala",
  phone: role === "CHILD" ? null : "+237690000002",
  idDocumentNumber: null,
  taxId: null,
  address: role === "CHILD" ? null : "Akwa, Douala",
  occupation: role === "CHILD" ? null : "Commerçante",
});

async function show(page: (props: { params: Promise<{ subscriptionId: string }> }) => Promise<ReactElement>) {
  return renderToStaticMarkup(await page({ params: Promise.resolve({ subscriptionId: "sub-1" }) }));
}

describe("subscription pages, for Afrikids Etudes", () => {
  beforeEach(() => {
    mocks.load.mockResolvedValue({
      id: "sub-1",
      productId: "etudes",
      selection: { age: AGE, paymentYears: 10, serviceYears: 4, annuity: 1_000_000 },
      premiumAmount: 446_112,
      status: "DETAILS_COMPLETED",
      persons: [
        person("CHILD", "Paul", "2018-02-03"),
        person("POLICYHOLDER", "Awa", BIRTH_DATE),
      ],
      beneficiaries: [],
      customerEmail: "client@example.com",
    });
  });

  it("asks for the parent and the child, without named beneficiaries", async () => {
    const html = await show(SubscriptionPage);
    for (const text of [
      "Assuré principal (vous)",
      "Enfant bénéficiaire",
      `${AGE} ans, comme dans votre devis`,
      "Moins de 21 ans",
      "Première cotisation annuelle",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain("Bénéficiaires en cas de décès");
    expect(html).not.toContain("Prime annuelle");
  });

  it("shows the parent and the child before signing", async () => {
    const html = await show(SignaturePage);
    expect(html).toContain("Vérifiez et signez");
    expect(html).toContain("Assuré et bénéficiaire");
    expect(html).toContain("/conditions-generales/etudes-cg-provisoire-1");
    expect(html).not.toContain("Bénéficiaires en cas de décès");
  });
});
