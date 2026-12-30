import { readBotCheck } from "@/lib/claims/bot-check";
import {
  CLAIM_DOCUMENTS,
  CLAIM_FILE_EXTENSIONS,
  selectClaimFiles,
} from "@/lib/claims/claim-files";
import { isClaimEmailValid, isClaimPhoneValid } from "@/lib/claims/claim-form-data";
import { logoAttachment, type Row } from "@/server/email/email-layout";
import type { Email, EmailAttachment } from "@/server/email/send-mail";
import { dayInCameroon } from "@/server/subscription/receipt/contract-dates";

import {
  buildClaimContent,
  CLAIM_TEXT_FIELDS,
  type ClaimContent,
  type ClaimTexts,
  formatDay,
} from "./claim-content";
import { buildClaimAcknowledgment, buildClaimEmail } from "./claim-email";

const REQUIRED_FIELDS = ["insuredName", "incidentDate", "incidentPlace"] as const;

const CLAIM_PDF_FILENAME = "declaration-sinistre.pdf";

function readTexts(data: FormData): ClaimTexts {
  return Object.fromEntries(
    CLAIM_TEXT_FIELDS.map((field) => {
      const value = data.get(field);
      return [field, typeof value === "string" ? value.trim() : ""];
    }),
  ) as ClaimTexts;
}

function readFiles(data: FormData, field: string): File[] {
  return data.getAll(field).filter((value): value is File => value instanceof File);
}

export interface SendClaimDependencies {
  /** Mailbox of the claims team, or null if it is not set. */
  to: string | null;
  sendMail: (email: Email) => Promise<void>;
  renderPdf: (claim: ClaimContent, logo: Buffer) => Promise<Buffer>;
  readLogo: () => Promise<Buffer>;
  /** Runs a task once the customer has the answer, so that they do not wait for it. */
  defer: (task: () => Promise<void>) => void;
  now: () => Date;
  /** Name of an error for the logs, without personal data. */
  describeError: (error: unknown) => string;
  /** Technical message for the server logs. Never contains personal data. */
  logError: (message: string) => void;
}

export type SendClaimResult =
  /**
   * `omittedFiles`: files that the team did not get. Also the answer to a robot,
   * so that it does not learn that nothing was sent.
   */
  | { ok: true; omittedFiles: string[] }
  | { ok: false; error: "INVALID_DATA" | "NOT_SENT" };

/**
 * The PDF and the logo. Returns null if they cannot be made: the declaration
 * then leaves as plain text, which is complete, instead of being lost.
 */
async function prepareDesign(
  { renderPdf, readLogo, describeError, logError }: SendClaimDependencies,
  claim: ClaimContent,
) {
  try {
    const logo = await readLogo();
    return {
      pdf: {
        filename: CLAIM_PDF_FILENAME,
        content: await renderPdf(claim, logo),
        contentType: "application/pdf",
      },
      logo: logoAttachment(logo),
    };
  } catch (error) {
    logError(`[claims] The PDF of a declaration could not be made. ${describeError(error)}`);
    return null;
  }
}

/** Tells the customer that we have the declaration. A failure changes nothing for it. */
async function sendAcknowledgment(
  { sendMail, describeError, logError }: SendClaimDependencies,
  texts: ClaimTexts,
  logo: EmailAttachment | undefined,
): Promise<void> {
  try {
    const { html, ...email } = buildClaimAcknowledgment(texts);
    await sendMail({
      to: texts.contactEmail,
      ...email,
      ...(logo && { html, attachments: [logo] }),
    });
  } catch (error) {
    logError(`[claims] The acknowledgment of a declaration was not sent. ${describeError(error)}`);
  }
}

/**
 * Sends a claim declaration to the claims team. Nothing is saved: the customer
 * is told that it was sent only if the mail server accepted the email. The
 * customer then gets an acknowledgment, if they gave a valid address.
 */
export async function sendClaim(
  dependencies: SendClaimDependencies,
  data: unknown,
): Promise<SendClaimResult> {
  const { to, sendMail, describeError, logError } = dependencies;
  if (!(data instanceof FormData)) {
    return { ok: false, error: "INVALID_DATA" };
  }
  const botCheck = readBotCheck(data);
  if (botCheck === "TRAP_FILLED" || botCheck === "TOO_FAST") {
    logError(`[claims] A submission was ignored, it looks like a robot: ${botCheck}.`);
    return { ok: true, omittedFiles: [] };
  }
  // Not silent: it could be a customer with a page opened before an update.
  if (botCheck === "MISSING") {
    return { ok: false, error: "INVALID_DATA" };
  }
  const texts = readTexts(data);
  if (REQUIRED_FIELDS.some((field) => !texts[field]) || !isClaimPhoneValid(texts.contactPhone)) {
    return { ok: false, error: "INVALID_DATA" };
  }
  if (!to) {
    logError("[claims] A declaration was not sent: CLAIMS_ALERT_EMAIL is not set.");
    return { ok: false, error: "NOT_SENT" };
  }

  const { kept, omitted } = selectClaimFiles([
    ...CLAIM_DOCUMENTS.flatMap(({ field, label, fileName }) =>
      readFiles(data, field)
        .slice(0, 1)
        .map((file) => ({ field, file, fileName, label: `${label} (${file.name})` })),
    ),
    ...readFiles(data, "photos").map((file, index) => ({
      field: "photos",
      file,
      fileName: `photo-${index + 1}`,
      label: file.name,
    })),
  ]);
  const omittedFiles = [
    ...data.getAll("omittedFiles").filter((name) => typeof name === "string"),
    ...omitted,
  ];

  try {
    // The names are ours: a file can never arrive with a dangerous extension.
    const files = await Promise.all(
      kept.map(async ({ field, file, fileName }) => ({
        field,
        filename: `${fileName}.${CLAIM_FILE_EXTENSIONS[file.type]}`,
        content: Buffer.from(await file.arrayBuffer()),
        contentType: file.type,
      })),
    );
    const claim = buildClaimContent(texts, {
      receivedOn: formatDay(dayInCameroon(dependencies.now())),
      files: [...CLAIM_DOCUMENTS, { field: "photos", label: "Photos" }].map(
        ({ field, label }): Row => [
          label,
          files
            .filter((file) => file.field === field)
            .map(({ filename }) => filename)
            .join(", ") || "non joint",
        ],
      ),
      omittedFiles,
    });
    const { html, ...email } = buildClaimEmail(claim);
    const attachments = files.map(({ filename, content, contentType }) => ({
      filename,
      content,
      contentType,
    }));
    const designed = await prepareDesign(dependencies, claim);
    await sendMail({
      to,
      ...email,
      ...(designed && { html }),
      attachments: designed
        ? [designed.pdf, ...attachments, designed.logo]
        : attachments,
    });
    if (isClaimEmailValid(texts.contactEmail)) {
      dependencies.defer(() => sendAcknowledgment(dependencies, texts, designed?.logo));
    }
    return { ok: true, omittedFiles };
  } catch (error) {
    logError(`[claims] A declaration was not sent. ${describeError(error)}`);
    return { ok: false, error: "NOT_SENT" };
  }
}
