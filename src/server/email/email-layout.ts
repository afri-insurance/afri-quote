import { BRAND_COLORS, COMPANY, type Company } from "@/server/subscription/receipt/company";

import type { EmailAttachment } from "./send-mail";

export type Row = [label: string, value: string];

const LOGO_CID = "afrilife-logo";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function toText(rows: Row[]): string[] {
  return rows.map(([label, value]) => `${label} : ${value}`);
}

export function toHtmlTable(rows: Row[]): string {
  const htmlRows = rows
    .map(
      ([label, value]) => `
            <tr>
              <td style="padding:8px 12px 8px 0;border-bottom:1px solid #e5e7eb;color:#6b7280;vertical-align:top">${escapeHtml(label)}</td>
              <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;font-weight:bold;vertical-align:top">${escapeHtml(value)}</td>
            </tr>`,
    )
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:14px">${htmlRows}
      </table>`;
}

/** Text that must be seen, on a coloured background. */
export function toHtmlNotice(text: string): string {
  return `<p style="padding:14px 16px;background:#fdf1ec;border-left:4px solid ${BRAND_COLORS.primary};font-weight:bold">${escapeHtml(text)}</p>`;
}

export function toHtmlHeading(text: string): string {
  return `<h2 style="margin:24px 0 8px;font-size:16px;color:${BRAND_COLORS.primary}">${escapeHtml(text)}</h2>`;
}

/** Logo and colours of the company around a content. The email must carry logoAttachment(). */
export function buildEmailHtml(email: {
  title: string;
  /** HTML: every value in it must already be escaped. */
  content: string;
  footer: string;
  company?: Company;
}): string {
  const company = email.company ?? COMPANY;
  const { width, height } = company.logo.email;
  return `
<div style="margin:0;padding:24px 12px;background:#f3f4f6">
  <div style="max-width:560px;margin:auto;background:#ffffff;border-top:4px solid ${BRAND_COLORS.primary};font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1f2937">
    <div style="padding:24px 24px 0;text-align:center">
      <img src="cid:${LOGO_CID}" alt="${escapeHtml(company.legalName)}" width="${width}" height="${height}" style="display:inline-block;border:0"/>
    </div>
    <div style="padding:16px 24px 24px">
      <h1 style="margin:0 0 16px;font-size:20px;color:${BRAND_COLORS.secondary};text-align:center">${escapeHtml(email.title)}</h1>
      ${email.content}
    </div>
    <div style="padding:16px 24px;background:${BRAND_COLORS.secondary};color:#ffffff;font-size:12px;text-align:center">
      ${escapeHtml(email.footer)}<br/>${escapeHtml(company.address)}
    </div>
  </div>
</div>`;
}

export function logoAttachment(content: Buffer): EmailAttachment {
  return { filename: "logo.png", content, contentType: "image/png", cid: LOGO_CID };
}
