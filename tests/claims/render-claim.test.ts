import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ClaimDocument } from "@/server/claims/ClaimDocument";
import {
  buildClaimContent,
  CLAIM_TEXT_FIELDS,
  type ClaimTexts,
} from "@/server/claims/claim-content";
import { buildClaimEmail } from "@/server/claims/claim-email";
import { renderClaim } from "@/server/claims/render-claim";
import { buildEmailHtml } from "@/server/email/email-layout";
import { AFRI_INSURANCE, COMPANY } from "@/server/subscription/receipt/company";
import { PdfHeader } from "@/server/subscription/receipt/pdf-layout";
import { readLogo } from "@/server/subscription/receipt/render-receipt";

const TEXTS = Object.fromEntries(
  CLAIM_TEXT_FIELDS.map((field) => [field, `${field}\nŊgono`]),
) as ClaimTexts;

const contentOf = (texts: ClaimTexts) =>
  buildClaimContent(texts, {
    receivedOn: "30/12/2026",
    files: [["Constat amiable", "constat.pdf"]],
    omittedFiles: ["photo.jpg"],
  });
const render = async (texts: ClaimTexts) =>
  renderClaim(contentOf(texts), await readLogo(AFRI_INSURANCE));
const countPages = (pdf: Buffer) => pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length;

it("makes a real PDF, even when a description is longer than a page", async () => {
  const pdf = await render(TEXTS);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");

  const long = await render({ ...TEXTS, circumstances: "Choc au carrefour. ".repeat(500) });
  expect(countPages(long)).toBeGreaterThan(countPages(pdf)!);
});

describe("company shown", () => {
  const logo = Buffer.from("logo");
  const { legalName, registration, approval, email } = AFRI_INSURANCE;

  it("is AFRI INSURANCE, never AFRILIFE, on a car claim", async () => {
    const pdf = JSON.stringify(ClaimDocument({ claim: contentOf(TEXTS), logo }));
    const header = JSON.stringify(PdfHeader({ logo, company: AFRI_INSURANCE }));
    const { html, text } = buildClaimEmail(contentOf(TEXTS));

    expect(pdf).toContain(legalName);
    for (const detail of [legalName, registration, approval, email]) {
      expect(header).toContain(detail);
    }
    expect(html).toContain(legalName);
    expect(html).toContain(email);
    // The id of the logo is technical: nobody sees it.
    expect(pdf + header + html.replace(/cid:[\w-]+/, "") + text).not.toMatch(/afrilife/i);
    expect(await readLogo(AFRI_INSURANCE)).not.toEqual(await readLogo());
  });

  it("stays AFRILIFE everywhere else", () => {
    const header = JSON.stringify(PdfHeader({ logo }));
    const html = buildEmailHtml({ title: "", content: "", footer: "" });
    expect(header).toContain(COMPANY.registration);
    expect(html).toContain("AFRILIFE INSURANCE S.A");
    expect(header + html).not.toContain(legalName);
  });
});
