import { DEFAULT_BENEFICIARIES } from "@/lib/subscription/beneficiary-form-text";
import { CONTRACT_NOTICE } from "@/lib/subscription/contract-notice";
import { formatBirthDate } from "@/lib/subscription/subscription-display";

import {
  buildReceipt,
  type PaidSubscription,
  type Receipt,
} from "../receipt/build-receipt";
import { BRAND_COLORS, COMPANY } from "../receipt/company";

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
  /** Lets the HTML show the file with src="cid:...". */
  cid?: string;
}

export interface Email {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: EmailAttachment[];
}

const NOT_GIVEN = "non renseigné";

const LOGO_CID = "afrilife-logo";

type Row = [label: string, value: string];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toText(rows: Row[]): string[] {
  return rows.map(([label, value]) => `${label} : ${value}`);
}

function subscriptionRows(receipt: Receipt): Row[] {
  return [
    ["Référence", receipt.reference],
    ["Produit", receipt.productName],
    ...receipt.selection.map((line): Row => [line.label, line.value]),
  ];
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
    ...paymentRows(receipt),
  ];
  const contact = `Une question ? ${COMPANY.phone} - ${COMPANY.email}`;

  const htmlRows = rows
    .map(
      ([label, value]) => `
            <tr>
              <td style="padding:8px 12px 8px 0;border-bottom:1px solid #e5e7eb;color:#6b7280;vertical-align:top">${escapeHtml(label)}</td>
              <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;font-weight:bold;vertical-align:top">${escapeHtml(value)}</td>
            </tr>`,
    )
    .join("");

  return {
    subject: `Votre souscription ${receipt.productName} est confirmée`,
    text: [
      `Bonjour ${firstName},`,
      "",
      intro,
      "",
      CONTRACT_NOTICE,
      "",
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
    html: `
<div style="margin:0;padding:24px 12px;background:#f3f4f6">
  <div style="max-width:560px;margin:auto;background:#ffffff;border-top:4px solid ${BRAND_COLORS.primary};font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1f2937">
    <div style="padding:24px 24px 0;text-align:center">
      <img src="cid:${LOGO_CID}" alt="${escapeHtml(COMPANY.legalName)}" width="88" height="100" style="display:inline-block;border:0"/>
    </div>
    <div style="padding:16px 24px 24px">
      <h1 style="margin:0 0 16px;font-size:20px;color:${BRAND_COLORS.secondary};text-align:center">Votre souscription est confirmée</h1>
      <p>Bonjour <strong>${escapeHtml(firstName)}</strong>,</p>
      <p>${escapeHtml(intro)}</p>
      <p style="padding:14px 16px;background:#fdf1ec;border-left:4px solid ${BRAND_COLORS.primary};font-weight:bold">${escapeHtml(CONTRACT_NOTICE)}</p>
      <h2 style="margin:24px 0 8px;font-size:16px;color:${BRAND_COLORS.primary}">Récapitulatif</h2>
      <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:14px">${htmlRows}
      </table>
      <p style="margin-top:20px">${escapeHtml(attachmentsNote)}</p>
      <p>Cordialement,<br/>L'équipe ${escapeHtml(COMPANY.legalName)}</p>
    </div>
    <div style="padding:16px 24px;background:${BRAND_COLORS.secondary};color:#ffffff;font-size:12px;text-align:center">
      ${escapeHtml(contact)}<br/>${escapeHtml(COMPANY.address)}
    </div>
  </div>
</div>`,
  };
}

/** Everything the staff needs to issue the contract in the internal software. */
export function buildStaffEmail(
  subscription: PaidSubscription,
  receipt: Receipt,
): Omit<Email, "to" | "attachments"> {
  const { policyholder } = receipt;
  return {
    subject: `[CONTRAT À ÉTABLIR] ${receipt.productName} - souscription ${receipt.reference}`,
    text: [
      "Une souscription en ligne est payée. Le contrat est promis au client sous 48 heures.",
      "",
      "SOUSCRIPTION",
      ...toText([
        ...subscriptionRows(receipt),
        ...receipt.contractLines.map((line): Row => [line.label, line.value]),
      ]),
      "",
      "SOUSCRIPTEUR",
      ...toText([
        ["Prénom", policyholder.firstName],
        ["Nom", policyholder.lastName],
        ["Date de naissance", formatBirthDate(policyholder.birthDate)],
        ["Lieu de naissance", policyholder.birthPlace ?? NOT_GIVEN],
        ["Téléphone", policyholder.phone ?? NOT_GIVEN],
        ["Numéro de CNI ou de passeport", policyholder.idDocumentNumber ?? NOT_GIVEN],
        ["NIU", policyholder.taxId ?? NOT_GIVEN],
        ["Adresse", policyholder.address ?? NOT_GIVEN],
        ["Profession", policyholder.occupation ?? NOT_GIVEN],
        ["Email", subscription.customerEmail ?? NOT_GIVEN],
      ]),
      "",
      "PERSONNES ASSURÉES",
      ...toText(
        receipt.persons.map((person): Row => [
          person.roleLabel,
          `${person.fullName}, date de naissance ${formatBirthDate(person.birthDate)}, lieu de naissance ${person.birthPlace ?? NOT_GIVEN}`,
        ]),
      ),
      "",
      "BÉNÉFICIAIRES EN CAS DE DÉCÈS",
      ...(subscription.beneficiaries.length === 0
        ? [`Aucun bénéficiaire désigné : ${DEFAULT_BENEFICIARIES}.`]
        : toText(
            subscription.beneficiaries.map((beneficiary): Row => [
              `${beneficiary.fullName} (${beneficiary.relationship})`,
              `${beneficiary.sharePercent} %`,
            ]),
          )),
      "",
      "PAIEMENT",
      ...toText([...paymentRows(receipt), ["Téléphone qui a payé", subscription.paymentPhone]]),
      "",
      "À faire :",
      "1. Établissez le contrat dans le logiciel interne.",
      "2. Envoyez-le au client par email, à l'adresse ci-dessus, avec les conditions générales.",
      "",
      "Le reçu de paiement et les conditions générales acceptées par le client sont joints à cet email.",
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
      {
        filename: "logo.png",
        content: await dependencies.readLogo(),
        contentType: "image/png",
        cid: LOGO_CID,
      },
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
  dependencies: ConfirmationDependencies & { staffEmail: string | null },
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
    ...buildStaffEmail(subscription, receipt),
    attachments: [
      await dependencies.attachReceipt(receipt),
      await dependencies.attachGeneralTerms(subscription),
    ],
  });
  return true;
}
