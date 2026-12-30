import { describe, expect, it, vi } from "vitest";

import type { Email } from "@/server/email/send-mail";
import {
  buildCustomerEmail,
  buildStaffEmail,
  sendCustomerConfirmation,
  sendStaffNotification,
} from "@/server/subscription/payment/confirmation-emails";
import { buildReceipt } from "@/server/subscription/receipt/build-receipt";

import { PAID_SUBSCRIPTION } from "../receipt/fixtures";

const RECEIPT = buildReceipt(PAID_SUBSCRIPTION);
const PDF = { filename: "recu.pdf", content: Buffer.from("pdf"), contentType: "application/pdf" };
const TERMS = { ...PDF, filename: "conditions.pdf" };

function createFake(subscription: typeof PAID_SUBSCRIPTION | null = PAID_SUBSCRIPTION) {
  return {
    findPaidSubscription: vi.fn(async () => subscription),
    attachReceipt: vi.fn(async () => PDF),
    attachGeneralTerms: vi.fn(async () => TERMS),
    readLogo: async () => Buffer.from("logo"),
    sendMail: vi.fn<(email: Email) => Promise<void>>(async () => {}),
    log: vi.fn<(message: string) => void>(),
  };
}

describe("customer email", () => {
  it("confirms the payment and announces the contract within 48 hours", () => {
    const email = buildCustomerEmail(RECEIPT);
    expect(email.subject).toBe("Votre souscription Afri Hemlé est confirmée");
    for (const content of [email.text, email.html]) {
      expect(content).toContain("48 heures");
      expect(content).toContain("PTN-9");
      expect(content).toContain("Paul Essai");
      expect(content).toContain("pas le contrat");
    }
  });

  it("leaves out the ID document number, the NIU, the address and the beneficiaries", () => {
    const email = buildCustomerEmail(RECEIPT);
    expect(email.text + email.html).not.toMatch(/CNI123|P0123456|Marie Essai|Rue 12|Commerçante/);
  });

  it("never lets a name change the HTML", () => {
    const { html } = buildCustomerEmail({
      ...RECEIPT,
      policyholder: { ...RECEIPT.policyholder, firstName: "<img src=x>" },
    });
    expect(html).not.toContain("<img src=x>");
    expect(html).toContain("&lt;img src=x&gt;");
  });

  it("goes to the customer's address with the receipt, the general terms and the logo", async () => {
    const fake = createFake();
    expect(await sendCustomerConfirmation(fake, "pay-1")).toBe(true);
    const email = fake.sendMail.mock.calls[0][0];
    expect(email.to).toBe("client@example.com");
    expect(email.attachments).toHaveLength(3);
    expect(email.attachments?.slice(0, 2)).toEqual([PDF, TERMS]);
    expect(fake.attachGeneralTerms).toHaveBeenCalledWith(PAID_SUBSCRIPTION);
    expect(email.html).toContain(`cid:${email.attachments?.[2].cid}`);
  });

  it("is not sent without an address, or for a payment that is not paid", async () => {
    const noAddress = createFake({ ...PAID_SUBSCRIPTION, customerEmail: null });
    expect(await sendCustomerConfirmation(noAddress, "pay-1")).toBe(false);
    expect(noAddress.sendMail).not.toHaveBeenCalled();
    await expect(sendCustomerConfirmation(createFake(null), "pay-1")).rejects.toThrow();
  });
});

describe("staff email", () => {
  it("contains what is needed to issue the contract", () => {
    const { subject, text } = buildStaffEmail(PAID_SUBSCRIPTION, RECEIPT);
    expect(subject).toBe("[CONTRAT À ÉTABLIR] Afri Hemlé - souscription sub-1");
    for (const detail of [
      "CNI123",
      "Date d'effet : 25/12/2026",
      "Fin du délai de carence : 25/03/2027",
      "NIU : P0123456",
      "Adresse : Rue 12, Akwa, Douala",
      "Profession : Commerçante",
      "Lieu de naissance : Bafoussam",
      "lieu de naissance Bafoussam",
      "Marie Essai (Mère) : 100 %",
      "12/05/1990",
      "03/02/2010",
      "+237690000002",
      "+237690000001",
      "client@example.com",
      "PTN-9",
    ]) {
      expect(text).toContain(detail);
    }
  });

  it("says so when there is no NIU and no beneficiary", () => {
    const subscription = {
      ...PAID_SUBSCRIPTION,
      persons: PAID_SUBSCRIPTION.persons.map((person) => ({ ...person, taxId: null })),
      beneficiaries: [],
    };
    const { text } = buildStaffEmail(subscription, buildReceipt(subscription));
    expect(text).toContain("NIU : non renseigné");
    expect(text).toContain("les ayants droit prévus par la loi");
  });

  it("goes to the staff mailbox with the receipt and the general terms", async () => {
    const fake = createFake();
    expect(
      await sendStaffNotification({ ...fake, staffEmail: "staff@example.com" }, "pay-1"),
    ).toBe(true);
    expect(fake.sendMail.mock.calls[0][0]).toMatchObject({
      to: "staff@example.com",
      attachments: [PDF, TERMS],
    });
  });

  it("waits while there is no mailbox, with a log line without personal data", async () => {
    const fake = createFake();
    expect(await sendStaffNotification({ ...fake, staffEmail: null }, "pay-1")).toBe(false);
    expect(fake.sendMail).not.toHaveBeenCalled();
    expect(fake.findPaidSubscription).not.toHaveBeenCalled();
    expect(fake.log.mock.calls[0][0]).toContain("pay-1");
  });
});
