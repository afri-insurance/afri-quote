import { beforeEach, describe, expect, it, vi } from "vitest";

import { MAX_CLAIM_FILES_BYTES } from "@/lib/claims/claim-files";
import { buildClaimFormData } from "@/lib/claims/claim-form-data";
import { sendClaim } from "@/server/claims/send-claim";
import type { Email } from "@/server/email/send-mail";
import { describeError } from "@/server/travel/describe-error";
import type { ClaimsDeclarationFormData } from "@/types/claims";

const TO = "claims@example.com";

const file = (name: string, type: string, content: BlobPart = name) =>
  new File([content], name, { type });

const FORM: ClaimsDeclarationFormData = {
  contactPhone: "6 90 00 00 00",
  contactEmail: "customer@example.com",
  insuredName: "TEST Awa Ngono",
  incidentDate: "2026-12-28",
  incidentPlace: "Akwa, Douala",
  vehiclePlate: "LT 1234 AB",
  policyNumber: "POL-77",
  coverageStart: "2026-01-01",
  coverageEnd: "2026-12-31",
  adverseName: "Paul Essomba",
  adversePlate: "CE 987 ZZ",
  adverseInsurer: "Autre Assurance",
  circumstances: "Choc au carrefour",
  damageInsuredVehicle: "Aile gauche",
  damageAdverseVehicle: "Pare-chocs",
  injuredCount: "1",
  deceasedCount: "0",
  insuranceCertificateNumber: "ATT-42",
  photos: [file("IMG_1.jpg", "image/jpeg"), file("IMG_2.png", "image/png")],
  insuranceCertificate: file("mon attestation.pdf", "application/pdf"),
};

const sendMail = vi.fn<(email: Email) => Promise<void>>();
const logError = vi.fn<(message: string) => void>();

const send = (data: unknown, to: string | null = TO) =>
  sendClaim({ to, sendMail, describeError, logError }, data);
const sendForm = async (changes: Partial<ClaimsDeclarationFormData> = {}) =>
  send(await buildClaimFormData({ ...FORM, ...changes }));
const sentEmail = () => sendMail.mock.calls[0]![0];

beforeEach(() => {
  sendMail.mockReset().mockResolvedValue(undefined);
  logError.mockReset();
});

describe("sendClaim", () => {
  it("sends every field to the claims team", async () => {
    expect(await sendForm()).toEqual({ ok: true, omittedFiles: [] });

    const { to, subject, text } = sentEmail();
    expect(to).toBe(TO);
    expect(subject).toBe("Déclaration de sinistre — TEST Awa Ngono");
    const { photos, insuranceCertificate, ...texts } = FORM;
    expect([photos.length, insuranceCertificate?.name]).toEqual([2, "mon attestation.pdf"]);
    for (const value of Object.values(texts)) {
      expect(text).toContain(value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1"));
    }
    expect(text).toContain("Assureur adverse : Autre Assurance");
    expect(text).toContain("N° d'attestation d'assurance : ATT-42");
  });

  it("attaches the files, under names that we choose", async () => {
    await sendForm();
    expect(sentEmail().attachments).toEqual([
      {
        filename: "attestation.pdf",
        content: Buffer.from("mon attestation.pdf"),
        contentType: "application/pdf",
      },
      { filename: "photo-1.jpg", content: Buffer.from("IMG_1.jpg"), contentType: "image/jpeg" },
      { filename: "photo-2.png", content: Buffer.from("IMG_2.png"), contentType: "image/png" },
    ]);
  });

  it("accepts a declaration without an email address", async () => {
    expect(await sendForm({ contactEmail: "" })).toMatchObject({ ok: true });
    expect(sentEmail().text).toContain("E-mail : non renseigné");
  });

  it.each([
    ["phone", { contactPhone: " " }],
    ["usable phone", { contactPhone: "12" }],
    ["insured name", { insuredName: " " }],
    ["date", { incidentDate: "" }],
    ["place", { incidentPlace: "" }],
  ])("refuses a declaration without a %s", async (_label, changes) => {
    expect(await sendForm(changes)).toEqual({ ok: false, error: "INVALID_DATA" });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it.each([undefined, null, "text", { insuredName: "A" }])("refuses %o", async (data) => {
    expect(await send(data)).toEqual({ ok: false, error: "INVALID_DATA" });
  });

  it("still sends the declaration when files are too heavy, and names them", async () => {
    const heavy = file("video.jpg", "image/jpeg", new Uint8Array(MAX_CLAIM_FILES_BYTES + 1));
    expect(await sendForm({ photos: [heavy, ...FORM.photos] })).toEqual({
      ok: true,
      omittedFiles: ["video.jpg"],
    });
    expect(sentEmail().attachments).toHaveLength(3);
    expect(sentEmail().text).toContain("trop lourdes");
    expect(sentEmail().text).toContain("- video.jpg");
  });

  it("checks the size and the type again on the server", async () => {
    const data = await buildClaimFormData({ ...FORM, photos: [] });
    data.append("photos", file("a.jpg", "image/jpeg", new Uint8Array(MAX_CLAIM_FILES_BYTES)));
    data.append("photos", file("virus.exe", "application/x-msdownload"));
    data.append("photos", file("page.svg", "image/svg+xml"));

    expect(await send(data)).toEqual({
      ok: true,
      omittedFiles: ["a.jpg", "virus.exe", "page.svg"],
    });
    expect(sentEmail().attachments).toHaveLength(1);
  });

  it("never says that it was sent when no address is set", async () => {
    const data = await buildClaimFormData(FORM);
    expect(await send(data, null)).toEqual({ ok: false, error: "NOT_SENT" });
    expect(sendMail).not.toHaveBeenCalled();
    expect(logError).toHaveBeenCalledOnce();
  });

  it("reports a failed email, without personal data in the logs", async () => {
    sendMail.mockRejectedValue(
      Object.assign(new Error("customer@example.com 690000000 Awa Ngono"), { code: "EAUTH" }),
    );
    expect(await sendForm()).toEqual({ ok: false, error: "NOT_SENT" });
    expect(logError.mock.calls).toEqual([["[claims] A declaration was not sent. Error EAUTH"]]);
  });
});
