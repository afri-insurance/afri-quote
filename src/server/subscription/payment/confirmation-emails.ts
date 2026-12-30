import { DEFAULT_BENEFICIARIES } from "@/lib/subscription/beneficiary-form-text";
import { CONTRACT_NOTICE } from "@/lib/subscription/contract-notice";
import { formatBirthDate } from "@/lib/subscription/subscription-display";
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

import {
  buildReceipt,
  type PaidSubscription,
  type Receipt,
} from "../receipt/build-receipt";
import { COMPANY } from "../receipt/company";

const NOT_GIVEN = "non renseigné";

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
    html: buildEmailHtml({
      title: "Votre souscription est confirmée",
      content: `<p>Bonjour <strong>${escapeHtml(firstName)}</strong>,</p>
      <p>${escapeHtml(intro)}</p>
      ${toHtmlNotice(CONTRACT_NOTICE)}
      ${toHtmlHeading("Récapitulatif")}
      ${toHtmlTable(rows)}
      <p style="margin-top:20px">${escapeHtml(attachmentsNote)}</p>
      <p>Cordialement,<br/>L'équipe ${escapeHtml(COMPANY.legalName)}</p>`,
      footer: contact,
    }),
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
