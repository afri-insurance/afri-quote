import { describe, expect, it, vi } from "vitest";

import type { Email } from "@/server/email/send-mail";
import {
  buildCustomerEmail,
  buildStaffEmail,
  sendCustomerConfirmation,
  sendStaffNotification,
} from "@/server/subscription/payment/confirmation-emails";
import { buildBulletin } from "@/server/subscription/bulletin/build-bulletin";
import { buildReceipt } from "@/server/subscription/receipt/build-receipt";

import { PAID_SUBSCRIPTION } from "../receipt/fixtures";

const RECEIPT = buildReceipt(PAID_SUBSCRIPTION);
const PDF = { filename: "recu.pdf", content: Buffer.from("pdf"), contentType: "application/pdf" };
const TERMS = { ...PDF, filename: "conditions.pdf" };
const BULLETIN = { ...PDF, filename: "bulletin.pdf" };

function createFake(subscription: typeof PAID_SUBSCRIPTION | null = PAID_SUBSCRIPTION) {
  return {
    findPaidSubscription: vi.fn(async () => subscription),
    attachReceipt: vi.fn(async () => PDF),
    attachGeneralTerms: vi.fn(async () => TERMS),
    attachBulletin: vi.fn(async () => BULLETIN),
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
    expect(fake.attachBulletin).not.toHaveBeenCalled();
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
  it("is a short summary that points to the PDF", () => {
    const { subject, text } = buildStaffEmail(RECEIPT);
    expect(subject).toBe("[CONTRAT À ÉTABLIR] Afri Hemlé - souscription sub-1");
    expect(text).toContain("Éloïse Essai");
    expect(text).toContain("bulletin de souscription joint");
    expect(text).toContain("48 heures");
    expect(text).not.toMatch(/CNI123|P0123456|Marie Essai|Rue 12|Commerçante/);
    expect(text.split("\n").length).toBeLessThan(10);
  });

  it("goes to the staff mailbox with the bulletin, the receipt and the general terms", async () => {
    const fake = createFake();
    expect(
      await sendStaffNotification({ ...fake, staffEmail: "staff@example.com" }, "pay-1"),
    ).toBe(true);
    expect(fake.sendMail.mock.calls[0][0]).toMatchObject({
      to: "staff@example.com",
      attachments: [BULLETIN, PDF, TERMS],
    });
    expect(fake.attachBulletin).toHaveBeenCalledWith(buildBulletin(PAID_SUBSCRIPTION, RECEIPT));
  });

  it("waits while there is no mailbox, with a log line without personal data", async () => {
    const fake = createFake();
    expect(await sendStaffNotification({ ...fake, staffEmail: null }, "pay-1")).toBe(false);
    expect(fake.sendMail).not.toHaveBeenCalled();
    expect(fake.findPaidSubscription).not.toHaveBeenCalled();
    expect(fake.log.mock.calls[0][0]).toContain("pay-1");
  });
});
