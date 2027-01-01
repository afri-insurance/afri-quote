import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildBulletin } from "@/server/subscription/bulletin/build-bulletin";
import { createSubscription } from "@/server/subscription/create-subscription";
import { readGeneralTerms } from "@/server/subscription/general-terms/read-general-terms";
import type { SubscriptionPageData } from "@/server/subscription/load-subscription-page";
import {
  buildCustomerEmail,
  buildStaffEmail,
} from "@/server/subscription/payment/confirmation-emails";
import { getRequiredRoles } from "@/server/subscription/persons/required-roles";
import { priceSelection } from "@/server/subscription/pricing";
import { describeSelection } from "@/server/subscription/pricing/describe-selection";
import { getProduct, getSubscribableProduct } from "@/server/subscription/products";
import { ETUDES } from "@/server/subscription/products/etudes";
import { buildContractProposal } from "@/server/subscription/proposal/build-contract-proposal";
import { renderContractProposal } from "@/server/subscription/proposal/render-contract-proposal";
import { buildReceipt } from "@/server/subscription/receipt/build-receipt";
import { ReceiptDocument } from "@/server/subscription/receipt/ReceiptDocument";
import { buildSubscriptionReview } from "@/server/subscription/review/build-review";
import { saveSubscriptionPersons, type PersonsUpdate } from "@/server/subscription/save-persons";

import { createFakeCreation } from "./fake-creation-store";
import { PAID_SUBSCRIPTION } from "./receipt/fixtures";

const TODAY = new Date("2026-12-30T10:00:00Z");
/** 37 176 FCFA a month in the rate table. */
const SELECTION = { age: 40, paymentYears: 10, serviceYears: 4, annuity: 1_000_000 };
const PREMIUM = 37_176;
const plain = (text: string) => text.replace(/\s/g, " ");

/** Invented data. */
const HOLDER = {
  role: "POLICYHOLDER",
  firstName: "Awa",
  lastName: "Essai",
  birthDate: "1986-05-12",
  birthPlace: "Douala",
  phone: "+237690000002",
  idDocumentNumber: "CNI123",
  taxId: "P0123456",
  address: "Rue 12, Akwa, Douala",
  occupation: "Commerçante",
};
const CHILD = {
  role: "CHILD",
  firstName: "Paul",
  lastName: "Essai",
  birthDate: "2018-02-03",
  birthPlace: "Douala",
  phone: null,
  idDocumentNumber: null,
  taxId: null,
  address: null,
  occupation: null,
};
const SCHOOL_NAME = "1er Lycée d'Essai, Douala";
const SCHOOL = {
  fullName: SCHOOL_NAME,
  relationship: "Établissement scolaire",
  sharePercent: 100,
};
const SUBSCRIPTION: SubscriptionPageData = {
  id: "sub-1",
  productId: "etudes",
  selection: SELECTION,
  premiumAmount: PREMIUM,
  status: "DETAILS_COMPLETED",
  persons: [CHILD, HOLDER],
  beneficiaries: [SCHOOL],
  customerEmail: "client@example.com",
};
const PAID = {
  ...PAID_SUBSCRIPTION,
  productId: "etudes",
  selection: SELECTION,
  amount: PREMIUM,
  persons: [CHILD, HOLDER],
  beneficiaries: [SCHOOL],
  generalTermsVersion: ETUDES.generalTermsVersion,
};

describe("Afrikids Etudes: product", () => {
  it("is open to online subscription", () => {
    expect(getProduct("etudes")).toBe(ETUDES);
    expect(ETUDES.company).toBe("AFRILIFE");
    expect(ETUDES.onlineSubscriptionEnabled).toBe(true);
    expect(getSubscribableProduct("etudes")).toBe(ETUDES);
  });

  it("announces the ages that the website accepts: 20 to 60", () => {
    expect(ETUDES.ageRules.POLICYHOLDER).toEqual({ min: 20, max: 60 });
    expect(ETUDES.contractProposal.legalNotices.join("\n")).toContain(
      "parent/tuteur âgé de 20 à 60 ans",
    );
    const price = (age: number) => priceSelection("etudes", { ...SELECTION, age, paymentYears: 5 });
    expect([19, 20, 60, 61].map((age) => price(age) !== null)).toEqual([false, true, true, false]);
  });

  it("uses the general terms of Hemlé for now", async () => {
    expect(ETUDES.generalTermsVersion).toBe("hemle-cg-1");
    expect((await readGeneralTerms(ETUDES.generalTermsVersion))?.subarray(0, 5).toString()).toBe(
      "%PDF-",
    );
  });

  it.each(["hemle", "etudes"])("never opens %s with provisional documents", (id) => {
    const product = getProduct(id);
    expect(
      product?.onlineSubscriptionEnabled &&
        `${product.generalTermsVersion} ${product.contractProposal.version}`.includes("provisoire"),
    ).toBe(false);
  });
});

describe("Afrikids Etudes: price", () => {
  it("is the first monthly contribution, for a clean selection", () => {
    expect(priceSelection("etudes", { ...SELECTION, premiumAmount: 1 })).toEqual({
      selection: SELECTION,
      premiumAmount: PREMIUM,
    });
  });

  it.each([
    null,
    {},
    { ...SELECTION, age: "40" },
    { ...SELECTION, age: 19 },
    { ...SELECTION, age: 61 },
    { ...SELECTION, age: 56 },
    { ...SELECTION, paymentYears: 4 },
    { ...SELECTION, serviceYears: 6 },
    { ...SELECTION, annuity: 1 },
    { ...SELECTION, annuity: 2_000_000 },
    { ...SELECTION, annuity: undefined },
  ])("refuses the selection %j", (selection) => {
    expect(priceSelection("etudes", selection)).toBeNull();
    expect(describeSelection("etudes", selection)).toBeNull();
    expect(getRequiredRoles("etudes", selection)).toBeNull();
  });

  it("saves the price of the server with the subscription", async () => {
    const fake = createFakeCreation();
    const result = await createSubscription(
      {
        ...fake.dependencies,
        findSubscribableProduct: () => ({ ...ETUDES, onlineSubscriptionEnabled: true }),
      },
      { userId: "user-1", productId: "etudes", selection: SELECTION },
    );
    expect(result.ok).toBe(true);
    expect(fake.saved[0]).toMatchObject({
      productId: "etudes",
      selection: SELECTION,
      premiumAmount: PREMIUM,
    });
  });
});

describe("Afrikids Etudes: persons", () => {
  async function save(holderBirthDate: string, childBirthDate: string, persons?: unknown[], school: unknown = ` ${SCHOOL_NAME} `) {
    const updates: PersonsUpdate[] = [];
    const result = await saveSubscriptionPersons(
      {
        getSignedInUserId: async () => "owner",
        findSubscribableProduct: () => ETUDES,
        today: () => TODAY,
        store: {
          findOwnedSubscription: async () => ({
            productId: "etudes",
            selection: SELECTION,
            status: "DRAFT" as const,
          }),
          replacePersons: async (update) => {
            updates.push(update);
            return true;
          },
        },
      },
      {
        subscriptionId: "sub-1",
        persons: persons ?? [
          { ...HOLDER, birthDate: holderBirthDate },
          { ...CHILD, birthDate: childBirthDate },
        ],
        beneficiaries: [
          { fullName: school, relationship: "Ami", sharePercent: "10" },
          { fullName: "Someone Else", relationship: "Ami", sharePercent: "90" },
        ],
      },
    );
    return { result, updates };
  }

  it("asks for the parent, the child and the school, and saves no other beneficiary", async () => {
    const { result, updates } = await save("1986-05-12", "2005-12-31");
    expect(result).toEqual({ ok: true, status: "DETAILS_COMPLETED" });
    expect(updates[0].persons.map((person) => person.role)).toEqual(["POLICYHOLDER", "CHILD"]);
    expect(updates[0].beneficiaries).toEqual([SCHOOL]);
  });

  it.each(["", "   ", "123", "<b>École</b>", "É".repeat(101), null, 5])(
    "refuses the school %j",
    async (school) => {
      const { result, updates } = await save("1986-05-12", "2018-02-03", undefined, school);
      expect(result).toMatchObject({
        ok: false,
        errors: [],
        beneficiaryErrors: [{ index: 0, field: "fullName", code: "INVALID_SCHOOL" }],
      });
      expect(updates).toEqual([]);
    },
  );

  it.each([
    ["a parent younger than in the quote", "1987-05-12", "2018-02-03", "POLICYHOLDER"],
    ["a parent older than in the quote", "1985-05-12", "2018-02-03", "POLICYHOLDER"],
    ["a child who is 21 today", "1986-05-12", "2005-12-30", "CHILD"],
  ])("refuses %s", async (_label, holder, child, role) => {
    const { result, updates } = await save(holder, child);
    expect(result).toMatchObject({
      ok: false,
      errors: [{ role, field: "birthDate", code: "AGE_OUT_OF_RANGE" }],
    });
    expect(updates).toEqual([]);
  });

  it("refuses a request without the child", async () => {
    expect((await save("", "", [HOLDER])).result).toMatchObject({
      ok: false,
      errors: [{ role: "CHILD", code: "MISSING_PERSON" }],
    });
  });
});

describe("Afrikids Etudes: review before signing", () => {
  const review = (overrides: Partial<SubscriptionPageData> = {}, today = TODAY) =>
    buildSubscriptionReview({ ...SUBSCRIPTION, ...overrides }, ETUDES, today);

  it("needs the school", () => {
    expect(review()).toMatchObject({
      ok: true,
      review: { premiumAmount: PREMIUM, beneficiaries: [SCHOOL] },
    });
    expect(review({ beneficiaries: [] })).toEqual({ ok: false, error: "INVALID_DATA" });
  });

  it("refuses a quote changed for a cheaper age after the details were saved", () => {
    expect(review({ selection: { ...SELECTION, age: 25 } })).toEqual({
      ok: false,
      error: "INVALID_DATA",
    });
  });

  it("refuses the price of the quote after a birthday", () => {
    expect(review({}, new Date("2027-05-12T10:00:00Z")).ok).toBe(false);
  });
});

describe("Afrikids Etudes: documents", () => {
  it("insures the parent only, for the benefit of the child", async () => {
    const result = buildContractProposal(SUBSCRIPTION, ETUDES, TODAY);
    if (!result.ok) throw new Error(result.error);
    const { proposal } = result;
    expect(proposal).toMatchObject({
      version: "etudes-conditions-particulieres-1",
      title: "Conditions Particulières — AFRIKIDS ÉTUDES — Rente Éducation",
      reservation: "Proposition — sous réserve d'encaissement de la première cotisation mensuelle",
    });
    expect(JSON.stringify(proposal)).not.toContain("provisoire");
    expect(proposal.insured.map((person) => [person.fullName, plain(person.capital)])).toEqual([
      ["Essai Awa", "1 000 000 FCFA"],
    ]);
    expect(proposal.beneficiaries).toEqual([
      { label: "Enfant bénéficiaire", value: "Essai Paul\n03/02/2018\nDouala" },
      { label: "Établissement scolaire", value: SCHOOL_NAME },
    ]);
    expect(plain(proposal.guarantees[0].label)).toContain(
      "Cotisation mensuelle (barème officiel) : 37 176 FCFA pendant 10 ans",
    );
    expect(plain(proposal.total)).toBe("37 176 FCFA");
    expect((await renderContractProposal(proposal)).subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("shows the child as beneficiary on the receipt, and no waiting period", () => {
    const receipt = buildReceipt(PAID);
    expect(receipt.personsTitle).toBe("Assuré et bénéficiaire");
    expect(receipt.persons.map((person) => person.roleLabel)).toEqual([
      "Assuré principal",
      "Enfant bénéficiaire",
    ]);
    expect(receipt.contractLines).toEqual([{ label: "Date d'effet", value: "25/12/2026" }]);
  });

  it("shows the school on the receipt, in both emails and to the staff", () => {
    const receipt = buildReceipt(PAID);
    const print = JSON.stringify(ReceiptDocument({ receipt, logo: Buffer.from("logo") }));
    const bulletin = JSON.stringify(buildBulletin(PAID, receipt));
    for (const content of [
      print,
      bulletin,
      buildCustomerEmail(receipt).text,
      buildStaffEmail(receipt).text,
    ]) {
      expect(content).toContain("Établissement scolaire");
      expect(content).toContain(SCHOOL_NAME);
    }
  });

  it("shows no school for Hemlé", () => {
    const receipt = buildReceipt(PAID_SUBSCRIPTION);
    expect(receipt.school).toBeNull();
    for (const content of [
      JSON.stringify(ReceiptDocument({ receipt, logo: Buffer.from("logo") })),
      JSON.stringify(buildBulletin(PAID_SUBSCRIPTION, receipt)),
      buildCustomerEmail(receipt).text,
      buildStaffEmail(receipt).text,
    ]) {
      expect(content).not.toContain("scolaire");
    }
  });

  it("explains the payment in the email, for this product only", () => {
    const etudes = buildCustomerEmail(buildReceipt(PAID));
    const hemle = buildCustomerEmail(buildReceipt(PAID_SUBSCRIPTION));
    for (const content of [etudes.text, etudes.html]) {
      expect(content).toContain(ETUDES.paymentNotice);
      expect(content).toContain("48 heures");
    }
    expect(hemle.text + hemle.html).not.toContain("cotisation");
  });

  it("explains the payment on the receipt, for this product only", () => {
    const print = (subscription: typeof PAID_SUBSCRIPTION) =>
      JSON.stringify(
        ReceiptDocument({ receipt: buildReceipt(subscription), logo: Buffer.from("logo") }),
      );
    expect(print(PAID)).toContain("Cette cotisation mensuelle active votre contrat");
    expect(print(PAID_SUBSCRIPTION)).not.toContain("cotisation");
  });

  it("does not tell the staff that no beneficiary was named", () => {
    const bulletin = buildBulletin(PAID, buildReceipt(PAID));
    expect(bulletin.sections.map((section) => section.title)).toEqual([
      "Souscription",
      "Souscripteur",
      "Assuré et bénéficiaire",
      "Paiement",
    ]);
  });
});
