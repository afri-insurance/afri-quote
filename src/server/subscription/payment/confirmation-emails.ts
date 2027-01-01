import { SCHOOL_LABEL } from "@/lib/subscription/beneficiary-form-text";
import { CONTRACT_NOTICE } from "@/lib/subscription/contract-notice";
import {
  buildEmailHtml,
  escapeHtml,
  logoAttachment,
  type Row,
  toHtmlHeading,
  toHtmlNotice,
  toHtmlTable,
  toText,
} from "@/server/email/email-layout";
import type { Email, EmailAttachment } from "@/server/email/send-mail";

import { type Bulletin, buildBulletin } from "../bulletin/build-bulletin";
import {
  buildReceipt,
  type PaidSubscription,
  type Receipt,
} from "../receipt/build-receipt";
import { COMPANY } from "../receipt/company";

function subscriptionRows(receipt: Receipt): Row[] {
  return [
    ["Référence", receipt.reference],
    ["Produit", receipt.productName],
    ...receipt.selection.map((line): Row => [line.label, line.value]),
  ];
}

/** Empty for a product that pays no school. */
function schoolRows({ school }: Receipt): Row[] {
  return school ? [[SCHOOL_LABEL, school]] : [];
}

function paymentRows(receipt: Receipt): Row[] {
  return [
    ["Prime payée", receipt.amount],
    ["Moyen de paiement", receipt.paymentMethod],
    ["Référence Smobilpay", receipt.ptn],
    ["Date du paiement", receipt.date],
  ];
}

/** Confirmation for the customer, with the logo and colours of the company. */
export function buildCustomerEmail(receipt: Receipt): Omit<Email, "to" | "attachments"> {
  const { firstName, lastName } = receipt.policyholder;
  const intro = `Merci pour votre confiance. Votre souscription ${receipt.productName} est enregistrée et votre paiement est confirmé.`;
  const attachmentsNote =
    "Vous trouverez en pièces jointes votre reçu et les conditions générales. Le reçu est une preuve de paiement, pas le contrat d'assurance.";
  const rows: Row[] = [
    ...subscriptionRows(receipt),
    ["Souscripteur", `${firstName} ${lastName}`],
    ...receipt.persons.map((person): Row => [person.roleLabel, person.fullName]),
    ...schoolRows(receipt),
    ...paymentRows(receipt),
  ];
  const notices = [receipt.paymentNotice, CONTRACT_NOTICE].filter((notice) => notice !== null);
  const contact = `Une question ? ${COMPANY.phone} - ${COMPANY.email}`;

  return {
    subject: `Votre souscription ${receipt.productName} est confirmée`,
    text: [
      `Bonjour ${firstName},`,
      "",
      intro,
      "",
      ...notices.flatMap((notice) => [notice, ""]),
      "Récapitulatif :",
      ...toText(rows),
      "",
      attachmentsNote,
      "",
      contact,
      "",
      "Cordialement,",
      `L'équipe ${COMPANY.legalName}`,
    ].join("\n"),
    html: buildEmailHtml({
      title: "Votre souscription est confirmée",
      content: `<p>Bonjour <strong>${escapeHtml(firstName)}</strong>,</p>
      <p>${escapeHtml(intro)}</p>
      ${notices.map(toHtmlNotice).join("\n      ")}
      ${toHtmlHeading("Récapitulatif")}
      ${toHtmlTable(rows)}
      <p style="margin-top:20px">${escapeHtml(attachmentsNote)}</p>
      <p>Cordialement,<br/>L'équipe ${escapeHtml(COMPANY.legalName)}</p>`,
      footer: contact,
    }),
  };
}

/** Short on purpose: the details are in the attached PDF. */
export function buildStaffEmail(receipt: Receipt): Omit<Email, "to" | "attachments"> {
  const { firstName, lastName } = receipt.policyholder;
  return {
    subject: `[CONTRAT À ÉTABLIR] ${receipt.productName} - souscription ${receipt.reference}`,
    text: [
      "Une souscription en ligne est payée. Le contrat est promis au client sous 48 heures.",
      "",
      ...toText([
        ["Produit", receipt.productName],
        ["Souscripteur", `${firstName} ${lastName}`],
        ...schoolRows(receipt),
        ["Prime payée", receipt.amount],
      ]),
      "",
      "Tous les détails et les étapes à suivre sont dans le bulletin de souscription joint (PDF).",
      "Le reçu de paiement et les conditions générales acceptées par le client sont aussi joints.",
    ].join("\n"),
  };
}

export interface ConfirmationDependencies {
  findPaidSubscription: (paymentId: string) => Promise<PaidSubscription | null>;
  /** The receipt as a PDF, ready to attach. */
  attachReceipt: (receipt: Receipt) => Promise<EmailAttachment>;
  /** The general terms the customer accepted, as a PDF. */
  attachGeneralTerms: (subscription: PaidSubscription) => Promise<EmailAttachment>;
  readLogo: () => Promise<Buffer>;
  sendMail: (email: Email) => Promise<void>;
  /** Technical message for the server logs. Never contains personal data. */
  log: (message: string) => void;
}

export interface StaffNotificationDependencies extends ConfirmationDependencies {
  /** Null while the mailbox is not set. */
  staffEmail: string | null;
  /** The details of the subscription as a PDF. */
  attachBulletin: (bulletin: Bulletin) => Promise<EmailAttachment>;
}

async function loadPaid(
  { findPaidSubscription }: ConfirmationDependencies,
  paymentId: string,
): Promise<PaidSubscription> {
  const subscription = await findPaidSubscription(paymentId);
  if (!subscription) {
    throw new Error("The payment has no paid subscription.");
  }
  return subscription;
}

/** Returns true if sent, false if the customer's account has no email address. */
export async function sendCustomerConfirmation(
  dependencies: ConfirmationDependencies,
  paymentId: string,
): Promise<boolean> {
  const subscription = await loadPaid(dependencies, paymentId);
  const to = subscription.customerEmail?.trim();
  if (!to) {
    dependencies.log(
      `[subscription] Payment ${paymentId}: the customer's account has no email address.`,
    );
    return false;
  }
  const receipt = buildReceipt(subscription);
  await dependencies.sendMail({
    to,
    ...buildCustomerEmail(receipt),
    attachments: [
      await dependencies.attachReceipt(receipt),
      await dependencies.attachGeneralTerms(subscription),
      logoAttachment(await dependencies.readLogo()),
    ],
  });
  return true;
}

/**
 * Sends a paid subscription to the staff mailbox. The mailbox does not exist
 * yet: without an address nothing is sent, and the staff email stays "not
 * sent" so that it leaves once the address is set. Returns true if sent.
 */
export async function sendStaffNotification(
  dependencies: StaffNotificationDependencies,
  paymentId: string,
): Promise<boolean> {
  if (!dependencies.staffEmail) {
    dependencies.log(
      `[subscription] Payment ${paymentId}: a contract must be issued, but no staff address is set.`,
    );
    return false;
  }
  const subscription = await loadPaid(dependencies, paymentId);
  const receipt = buildReceipt(subscription);
  await dependencies.sendMail({
    to: dependencies.staffEmail,
    ...buildStaffEmail(receipt),
    attachments: [
      await dependencies.attachBulletin(buildBulletin(subscription, receipt)),
      await dependencies.attachReceipt(receipt),
      await dependencies.attachGeneralTerms(subscription),
    ],
  });
  return true;
}
