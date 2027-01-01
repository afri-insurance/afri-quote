import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ load: vi.fn() }));

vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({}) }));

vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({
  getServerSession: async () => ({ user: { id: "user-1" } }),
}));
vi.mock("@/auth", () => ({ authOptions: {} }));
vi.mock("next/navigation", () => ({
  notFound: vi.fn(),
  redirect: vi.fn(),
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/actions/subscription.actions", () => ({}));
vi.mock("@/server/subscription/load-subscription-page", () => ({
  loadOwnedSubscription: mocks.load,
}));

import SubscriptionPage from "@/app/(website)/souscription/[subscriptionId]/page";
import PaymentPage from "@/app/(website)/souscription/[subscriptionId]/paiement/page";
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
  const load = (overrides: object = {}) =>
    mocks.load.mockResolvedValue({
      id: "sub-1",
      productId: "etudes",
      selection: { age: AGE, paymentYears: 10, serviceYears: 4, annuity: 1_000_000 },
      premiumAmount: 37_176,
      status: "DETAILS_COMPLETED",
      persons: [
        person("CHILD", "Paul", "2018-02-03"),
        person("POLICYHOLDER", "Awa", BIRTH_DATE),
      ],
      beneficiaries: [
        {
          fullName: "Lycée d&Essai",
          relationship: "Établissement scolaire",
          sharePercent: 100,
        },
      ],
      customerEmail: "client@example.com",
      ...overrides,
    });
  beforeEach(() => {
    load();
  });

  it("asks for the parent, the child and the school, without named beneficiaries", async () => {
    const html = await show(SubscriptionPage);
    for (const text of [
      "Assuré principal (vous)",
      "Enfant bénéficiaire",
      `${AGE} ans, comme dans votre devis`,
      "Moins de 21 ans",
      "Établissement scolaire",
      'value="Lycée d&amp;Essai"',
      "Première cotisation mensuelle",
    ]) {
      expect(html).toContain(text);
    }
    expect(html).not.toContain("Bénéficiaires en cas de décès");
    expect(html).not.toContain("Prime annuelle");
  });

  it("shows the parent, the child and the school before signing", async () => {
    const html = await show(SignaturePage);
    expect(html).toContain("Vérifiez et signez");
    expect(html).toContain("Assuré et bénéficiaire");
    expect(html).toContain("Lycée d&amp;Essai");
    expect(html).toContain("/conditions-generales/hemle-cg-1");
    expect(html).not.toContain("Bénéficiaires en cas de décès");
  });

  it.each(["SIGNED", "PAID"])("explains what the payment is for (%s)", async (status) => {
    load({ status });
    const html = await show(PaymentPage);
    expect(html).toContain(
      "Cette cotisation mensuelle active votre contrat. Nos services vous contacteront pour le règlement des cotisations suivantes.",
    );
    expect(html.replace(/\s/g, " ")).toContain("37 176 FCFA");
  });

  it("says nothing more on the payment page of Hemlé", async () => {
    load({
      status: "SIGNED",
      productId: "hemle",
      selection: { formula: "CAPI", option: "ESSENTIEL", withChild: false },
    });
    expect(await show(PaymentPage)).not.toContain("cotisation");
  });
});

describe("end of a subscription, for both products", () => {
  it.each([
    ["etudes", { age: AGE, paymentYears: 10, serviceYears: 4, annuity: 1_000_000 }],
    ["hemle", { formula: "CAPI", option: "ESSENTIEL", withChild: false }],
  ])("offers the receipt now and the contract later (%s)", async (productId, selection) => {
    mocks.load.mockResolvedValue({
      id: "sub-1",
      productId,
      selection,
      premiumAmount: 4_500,
      status: "PAID",
      persons: [],
      beneficiaries: [],
      customerEmail: "client@example.com",
    });
    for (const page of [PaymentPage, SubscriptionPage]) {
      const html = await show(page);
      expect(html).toContain("Votre reçu");
      expect(html).toContain("Télécharger mon reçu");
      expect(html).toContain("Votre contrat sera établi dans les 48 heures");
      expect(html).not.toContain("Téléchargez-le");
    }
  });
});
