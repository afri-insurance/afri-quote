import { QUOTE_PORTAL_SUPPORT } from "@/lib/constants/quote-portal";
import {
  buildEmailHtml,
  escapeHtml,
  toHtmlHeading,
  toHtmlNotice,
  toHtmlTable,
  toText,
  type Row,
} from "@/server/email/email-layout";
import type { Email } from "@/server/email/send-mail";
import { AFRI_INSURANCE } from "@/server/subscription/receipt/company";

import { CLAIM_TITLE, type ClaimContent, type ClaimTexts, formatDay } from "./claim-content";

export const OMITTED_FILES_WARNING =
  "Ces pièces étaient trop lourdes ou d'un format non accepté, et ne sont pas jointes. Demandez-les au déclarant :";

type EmailContent = Required<Pick<Email, "subject" | "text" | "html">>;

/**
 * Email for the claims team. The text holds the whole declaration, in case the
 * PDF is missing. The HTML is a summary: it is only used with the PDF.
 */
export function buildClaimEmail(claim: ClaimContent): EmailContent {
  const intro = `Sinistre automobile déclaré sur le site le ${claim.receivedOn}.`;
  const hasOmittedFiles = claim.omittedFiles.length > 0;
  return {
    subject: `Déclaration de sinistre — ${claim.insuredName.replace(/\s+/g, " ")}`,
    text: [
      CLAIM_TITLE,
      intro,
      "",
      ...claim.sections.flatMap(({ title, rows }) => [title.toUpperCase(), ...toText(rows), ""]),
      "PIÈCES JOINTES",
      ...toText(claim.files),
      ...(hasOmittedFiles
        ? ["", OMITTED_FILES_WARNING, ...claim.omittedFiles.map((name) => `- ${name}`)]
        : []),
    ].join("\n"),
    html: buildEmailHtml({
      title: CLAIM_TITLE,
      content: `<p>${escapeHtml(intro)}</p>
      ${toHtmlNotice("La déclaration complète est dans le PDF joint à cet e-mail.")}
      ${toHtmlHeading("Résumé")}
      ${toHtmlTable(claim.summary)}
      ${toHtmlHeading("Pièces jointes")}
      ${toHtmlTable(claim.files)}
      ${hasOmittedFiles ? toHtmlNotice(`${OMITTED_FILES_WARNING} ${claim.omittedFiles.join(", ")}`) : ""}`,
      footer: `${AFRI_INSURANCE.phone} - ${AFRI_INSURANCE.email}`,
      company: AFRI_INSURANCE,
    }),
  };
}

/** Anyone can type an address in the form: we never repeat a long text to it. */
const MAX_RECALLED_LENGTH = 80;

function recall(value: string): string {
  const line = value.replace(/\s+/g, " ");
  return line.length > MAX_RECALLED_LENGTH ? `${line.slice(0, MAX_RECALLED_LENGTH)}…` : line;
}

/** Email for the customer: we have received the declaration. */
export function buildClaimAcknowledgment(
  texts: Pick<ClaimTexts, "insuredName" | "incidentDate" | "incidentPlace">,
): EmailContent {
  const title = "Votre déclaration de sinistre a bien été reçue";
  const received =
    "Nous avons bien reçu votre déclaration de sinistre automobile. Notre équipe va la prendre en charge.";
  const { phone, phoneHours, email } = QUOTE_PORTAL_SUPPORT;
  const help = `En cas de problème ou pour toute question, contactez-nous au ${phone} (${phoneHours}) ou à l'adresse ${email}.`;
  const rows: Row[] = [
    ["Nom de l'assuré", recall(texts.insuredName)],
    ["Date de l'accident", recall(formatDay(texts.incidentDate))],
    ["Lieu de l'accident", recall(texts.incidentPlace)],
  ];
  return {
    subject: `${title} — Afri Insurance`,
    text: ["Bonjour,", "", received, "", ...toText(rows), "", help, "", AFRI_INSURANCE.legalName].join("\n"),
    html: buildEmailHtml({
      title,
      content: `<p>Bonjour,</p>
      <p>${escapeHtml(received)}</p>
      ${toHtmlHeading("Rappel de votre déclaration")}
      ${toHtmlTable(rows)}
      ${toHtmlNotice(help)}`,
      footer: `${phone} - ${email}`,
      company: AFRI_INSURANCE,
    }),
  };
}
