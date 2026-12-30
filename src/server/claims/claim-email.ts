import {
  buildEmailHtml,
  escapeHtml,
  toHtmlHeading,
  toHtmlNotice,
  toHtmlTable,
  toText,
} from "@/server/email/email-layout";
import type { Email } from "@/server/email/send-mail";
import { AFRI_INSURANCE } from "@/server/subscription/receipt/company";

import { CLAIM_TITLE, type ClaimContent } from "./claim-content";

export const OMITTED_FILES_WARNING =
  "Ces pièces étaient trop lourdes ou d'un format non accepté, et ne sont pas jointes. Demandez-les au déclarant :";

/**
 * Email for the claims team. The text holds the whole declaration, in case the
 * PDF is missing. The HTML is a summary: it is only used with the PDF.
 */
export function buildClaimEmail(claim: ClaimContent): Required<Pick<Email, "subject" | "text" | "html">> {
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
