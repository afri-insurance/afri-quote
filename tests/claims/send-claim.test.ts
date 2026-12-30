import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TrapField } from "@/components/Claims/sections/TrapField";
import { appendBotCheck, MIN_FILL_TIME_MS } from "@/lib/claims/bot-check";
import { MAX_CLAIM_FILES_BYTES } from "@/lib/claims/claim-files";
import { buildClaimFormData } from "@/lib/claims/claim-form-data";
import { QUOTE_PORTAL_SUPPORT } from "@/lib/constants/quote-portal";
import type { ClaimContent } from "@/server/claims/claim-content";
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
  adverseInsurer: "Assurances & Réassurance Africaines (AREA)",
  circumstances: "Choc au carrefour",
  damageInsuredVehicle: "Aile gauche",
  damageAdverseVehicle: "Pare-chocs",
  injuredCount: "1",
  deceasedCount: "0",
  insuranceCertificateNumber: "ATT-42",
  photos: [file("IMG_1.jpg", "image/jpeg"), file("IMG_2.png", "image/png")],
  amicableReport: null,
  vehicleRegistration: null,
};

/** What the form sends. By default, filled in by a person. */
async function buildData(form: ClaimsDeclarationFormData, botCheck = {}): Promise<FormData> {
  const data = await buildClaimFormData(form);
  appendBotCheck(data, { trap: "", elapsedMs: 60_000, ...botCheck });
  return data;
}

const sendMail = vi.fn<(email: Email) => Promise<void>>();
const logError = vi.fn<(message: string) => void>();
const renderPdf = vi.fn<(claim: ClaimContent, logo: Buffer) => Promise<Buffer>>();

const CLAIM_PDF = {
  filename: "declaration-sinistre.pdf",
  content: Buffer.from("pdf"),
  contentType: "application/pdf",
};
const LOGO = expect.objectContaining({ filename: "logo.png" });

/** What runs after the answer to the customer. */
let deferred: (() => Promise<void>)[] = [];
const runDeferred = () => Promise.all(deferred.map((task) => task()));

const send = (data: unknown, to: string | null = TO) =>
  sendClaim(
    {
      to,
      sendMail,
      renderPdf,
      readLogo: async () => Buffer.from("logo"),
      defer: (task) => deferred.push(task),
      now: () => new Date("2026-12-30T23:30:00Z"),
      describeError,
      logError,
    },
    data,
  );
const sendForm = async (changes: Partial<ClaimsDeclarationFormData> = {}) =>
  send(await buildData({ ...FORM, ...changes }));
const sentEmail = () => sendMail.mock.calls[0]![0];

beforeEach(() => {
  deferred = [];
  sendMail.mockReset().mockResolvedValue(undefined);
  renderPdf.mockReset().mockResolvedValue(CLAIM_PDF.content);
  logError.mockReset();
});

describe("sendClaim", () => {
  it("sends every field to the claims team", async () => {
    expect(await sendForm()).toEqual({ ok: true, omittedFiles: [] });

    const { to, subject, text, html } = sentEmail();
    expect(to).toBe(TO);
    expect(subject).toBe("Déclaration de sinistre — TEST Awa Ngono");
    const inPdf = renderPdf.mock.calls[0]![0].sections.flatMap(({ rows }) => rows).join("\n");
    for (const value of Object.values(FORM)) {
      if (typeof value !== "string") continue;
      const shown = value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");
      expect(text).toContain(shown);
      expect(inPdf).toContain(shown);
    }
    expect(text).toContain("Assureur adverse : Assurances & Réassurance Africaines (AREA)");
    expect(html).toContain("Assurances &amp; Réassurance Africaines (AREA)");
    expect(inPdf).toContain("Assureur adverse,Assurances & Réassurance Africaines (AREA)");
    expect(text).toContain("N° d'attestation d'assurance : ATT-42");
  });

  it("sends a designed email that says it is a car claim, with the PDF", async () => {
    await sendForm({ insuredName: "<img src=x>" });
    const { html, text, attachments } = sentEmail();
    for (const content of [html, text]) {
      expect(content).toContain("Sinistre automobile");
      // 23:30 UTC is already the next day in Cameroon.
      expect(content).toContain("31/12/2026");
    }
    expect(html).toContain("&lt;img src=x&gt;");
    expect(html).not.toContain("<img src=x>");
    expect(attachments?.[0]).toEqual(CLAIM_PDF);
    expect(html).toContain(`cid:${attachments?.at(-1)?.cid}`);
  });

  it("still sends the whole declaration as text when the PDF cannot be made", async () => {
    renderPdf.mockRejectedValue(new Error("Awa Ngono"));
    expect(await sendForm()).toEqual({ ok: true, omittedFiles: [] });
    expect(sentEmail().html).toBeUndefined();
    expect(sentEmail().text).toContain("Choc au carrefour");
    expect(sentEmail().attachments).toHaveLength(2);
    expect(logError.mock.calls).toEqual([
      ["[claims] The PDF of a declaration could not be made. Error"],
    ]);
  });

  it("attaches the optional documents and says which ones came", async () => {
    await sendForm({
      amicableReport: file("scan 001.pdf", "application/pdf"),
      vehicleRegistration: file("IMG_9.jpg", "image/jpeg"),
    });
    expect(sentEmail().attachments?.map(({ filename }) => filename)).toEqual([
      "declaration-sinistre.pdf",
      "constat.pdf",
      "carte-grise.jpg",
      "photo-1.jpg",
      "photo-2.png",
      "logo.png",
    ]);
    expect(renderPdf.mock.calls[0]![0].files).toEqual([
      ["Constat amiable", "constat.pdf"],
      ["Carte grise", "carte-grise.jpg"],
      ["Photos", "photo-1.jpg, photo-2.png"],
    ]);
    expect(sentEmail().html).toContain("carte-grise.jpg");
  });

  it("names a document that is too heavy, and sends the rest", async () => {
    const heavy = file("scan.pdf", "application/pdf", new Uint8Array(MAX_CLAIM_FILES_BYTES + 1));
    const omittedFiles = ["Constat amiable (scan.pdf)"];
    expect(await sendForm({ amicableReport: heavy })).toEqual({ ok: true, omittedFiles });
    expect(sentEmail().text).toContain("Constat amiable : non joint");
    expect(sentEmail().html).toContain(omittedFiles[0]);
    expect(renderPdf.mock.calls[0]![0].omittedFiles).toEqual(omittedFiles);
    expect(sentEmail().attachments).toHaveLength(4);
  });

  it("attaches the photos alone when there is no document, under names that we choose", async () => {
    await sendForm();
    expect(sentEmail().text).toContain("Carte grise : non joint");
    expect(sentEmail().attachments).toEqual([
      CLAIM_PDF,
      { filename: "photo-1.jpg", content: Buffer.from("IMG_1.jpg"), contentType: "image/jpeg" },
      { filename: "photo-2.png", content: Buffer.from("IMG_2.png"), contentType: "image/png" },
      LOGO,
    ]);
  });

  it.each([
    ["contactEmail", "E-mail"],
    ["adverseInsurer", "Assureur adverse"],
  ])("accepts a declaration without %s", async (field, label) => {
    expect(await sendForm({ [field]: "" })).toMatchObject({ ok: true });
    expect(sentEmail().text).toContain(`${label} : non renseigné`);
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
    expect(sentEmail().attachments).toHaveLength(4);
    expect(sentEmail().text).toContain("trop lourdes");
    expect(sentEmail().text).toContain("- video.jpg");
  });

  it("checks the size and the type again on the server", async () => {
    const data = await buildData({ ...FORM, photos: [] });
    data.append("photos", file("a.jpg", "image/jpeg", new Uint8Array(MAX_CLAIM_FILES_BYTES + 1)));
    data.append("photos", file("virus.exe", "application/x-msdownload"));
    data.append("photos", file("page.svg", "image/svg+xml"));

    expect(await send(data)).toEqual({
      ok: true,
      omittedFiles: ["a.jpg", "virus.exe", "page.svg"],
    });
    expect(sentEmail().attachments).toEqual([CLAIM_PDF, LOGO]);
  });

  it("never says that it was sent when no address is set", async () => {
    const data = await buildData(FORM);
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
    expect(deferred).toEqual([]);
  });
});

describe("acknowledgment to the customer", () => {
  it("leaves after the email to the claims team, with the support contacts", async () => {
    await sendForm();
    expect(sendMail.mock.calls.map(([{ to }]) => to)).toEqual([TO]);
    await runDeferred();
    expect(sendMail.mock.calls.map(([{ to }]) => to)).toEqual([TO, FORM.contactEmail]);

    const { subject, text, html, attachments } = sendMail.mock.calls[1]![0];
    expect(subject).toBe("Votre déclaration de sinistre a bien été reçue — Afri Insurance");
    for (const content of [text, html]) {
      for (const value of [
        "TEST Awa Ngono",
        "28/12/2026",
        "Akwa, Douala",
        QUOTE_PORTAL_SUPPORT.phone,
        QUOTE_PORTAL_SUPPORT.email,
      ]) {
        expect(content).toContain(value);
      }
      expect(content).not.toContain(TO);
      expect(content).not.toContain("AFRILIFE");
    }
    // Only the logo: neither the PDF nor the photos.
    expect(attachments).toEqual([LOGO]);
  });

  it.each([
    "",
    "customer",
    "a@example.com,b@example.com",
    "a@example.com;b@example.com",
    "A <a@example.com>",
    "a@example.com b@example.com",
    `${"a".repeat(250)}@example.com`,
  ])("is not sent to %o, and the declaration still is", async (contactEmail) => {
    expect(await sendForm({ contactEmail })).toMatchObject({ ok: true });
    await runDeferred();
    expect(sendMail).toHaveBeenCalledOnce();
  });

  it("does not fail the declaration when it cannot be sent, and logs no personal data", async () => {
    sendMail
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(
        Object.assign(new Error("customer@example.com Awa Ngono"), { code: "EENVELOPE" }),
      );
    expect(await sendForm()).toEqual({ ok: true, omittedFiles: [] });
    await runDeferred();
    expect(logError.mock.calls).toEqual([
      ["[claims] The acknowledgment of a declaration was not sent. Error EENVELOPE"],
    ]);
  });

  it("is sent as plain text when the logo cannot be used", async () => {
    renderPdf.mockRejectedValue(new Error("no PDF"));
    await sendForm();
    await runDeferred();
    const { text, html, attachments } = sendMail.mock.calls[1]![0];
    expect(text).toContain(QUOTE_PORTAL_SUPPORT.phone);
    expect(html).toBeUndefined();
    expect(attachments).toBeUndefined();
  });

  it("escapes and shortens what was typed in the form", async () => {
    await sendForm({ insuredName: "<img src=x>", incidentPlace: "x".repeat(5000) });
    await runDeferred();
    const { text, html } = sendMail.mock.calls[1]![0];
    expect(html).not.toContain("<img src=x>");
    expect(text).not.toContain("x".repeat(81));
  });
});

describe("protection against robots", () => {
  it.each([
    ["the trap is filled in", { trap: "https://spam.example" }, "TRAP_FILLED"],
    ["it is sent too fast", { elapsedMs: MIN_FILL_TIME_MS - 1 }, "TOO_FAST"],
    ["the time is negative", { elapsedMs: -5000 }, "TOO_FAST"],
  ])("sends no email when %s, and does not say so", async (_label, botCheck, reason) => {
    expect(await send(await buildData(FORM, botCheck))).toEqual({ ok: true, omittedFiles: [] });
    await runDeferred();
    expect(sendMail).not.toHaveBeenCalled();
    expect(renderPdf).not.toHaveBeenCalled();
    expect(logError.mock.calls).toEqual([
      [`[claims] A submission was ignored, it looks like a robot: ${reason}.`],
    ]);
  });

  it("accepts a person, from the shortest time allowed", async () => {
    await send(await buildData(FORM, { elapsedMs: MIN_FILL_TIME_MS }));
    await runDeferred();
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it.each([null, "", "soon"])("refuses openly a request with the time %o", async (elapsed) => {
    const data = await buildClaimFormData(FORM);
    if (elapsed !== null) data.append("elapsedMs", elapsed);
    expect(await send(data)).toEqual({ ok: false, error: "INVALID_DATA" });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("hides the trap from people, screen readers, the keyboard and autofill", () => {
    const html = renderToStaticMarkup(createElement(TrapField));
    expect(html).toMatch(/^<div aria-hidden="true"/);
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('autoComplete="off"');
  });
});
