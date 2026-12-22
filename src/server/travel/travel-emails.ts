import type { TravelOrderRecord } from "./process-travel-order";

export interface EmailContent {
  subject: string;
  text: string;
  html?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Email sent to the customer once the contract exists. */
export function buildContractEmail(input: {
  firstName: string;
  loginLink: string;
  hasAttachment: boolean;
}): EmailContent {
  const firstName = escapeHtml(input.firstName);
  const loginLink = escapeHtml(input.loginLink);
  return {
    subject: "Votre contrat Afri Insurance",
    text: [
      `Bonjour ${input.firstName},`,
      "",
      "Merci pour votre confiance ! Votre assurance voyage est confirmée.",
      input.hasAttachment
        ? "Votre contrat est joint à cet email (même document que sur la page de confirmation)."
        : "Votre contrat est disponible dans votre espace client (lien ci-dessous).",
      "",
      "Accédez à votre espace client :",
      input.loginLink,
      "",
      "Ce lien est valable 24 heures.",
      "",
      "Cordialement,",
      "L'équipe Afri Insurance",
    ].join("\n"),
    html: `
      <div style="font-family:sans-serif;max-width:560px;margin:auto">
        <p>Bonjour <strong>${firstName}</strong>,</p>
        <p>Merci pour votre confiance&nbsp;! Votre assurance voyage est confirmée.</p>
        ${
          input.hasAttachment
            ? `<p><strong>Votre contrat est joint à cet email</strong> (le même document que vous pouvez télécharger après paiement).</p>`
            : `<p>Votre contrat est disponible dans votre espace client via le lien ci-dessous.</p>`
        }
        <p style="margin:32px 0">
          <a
            href="${loginLink}"
            style="display:inline-block;padding:12px 28px;background:#1a56db;color:#fff;border-radius:6px;text-decoration:none;font-weight:bold;font-size:15px"
          >
            Accéder à mon espace client
          </a>
        </p>
        <p>
          <small style="color:#6b7280">
            Lien valable 24&nbsp;heures. Si vous n'avez pas fait cette demande, ignorez simplement cet email.
          </small>
        </p>
        <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0"/>
        <p style="color:#6b7280;font-size:13px">Cordialement,<br/>L'équipe Afri Insurance</p>
      </div>
    `,
  };
}

/** What happened and what the team must do, for each reason. */
const ALERTS: Record<string, { problem: string; todo: string[] }> = {
  TOO_LONG: {
    problem: "Le paiement n'est toujours pas confirmé après 30 minutes.",
    todo: [
      "Cherchez la transaction dans votre espace Smobilpay avec les références ci-dessus.",
      "Si le client a payé : mettez « status » à PAID (voir plus bas). Le site demandera alors le contrat.",
      "S'il n'a pas payé : mettez « status » à PAYMENT_FAILED.",
    ],
  },
  AMOUNT_MISMATCH: {
    problem: "Le montant payé est inférieur au montant demandé, ou il est illisible.",
    todo: [
      "Vérifiez le montant dans votre espace Smobilpay.",
      "Si le montant est correct : mettez « status » à PAID (voir plus bas).",
      "Sinon : contactez le client.",
    ],
  },
  REFERENCE_MISMATCH: {
    problem: "Plusieurs paiements portent la même référence.",
    todo: [
      "Cherchez le paiement de ce client dans votre espace Smobilpay (téléphone, montant, date).",
      "S'il a payé : mettez « status » à PAID (voir plus bas). Sinon : mettez PAYMENT_FAILED.",
    ],
  },
  INSURER_REFUSED: {
    problem: "LE CLIENT A PAYÉ, mais CoverEdge a refusé de créer le contrat.",
    todo: [
      "Demandez la raison à CoverEdge, ou créez le contrat avec eux.",
      "Si le contrat est créé à la main : écrivez son numéro dans « externalPolicyId », puis mettez « status » à CONTRACT_ISSUED. Le site enverra l'email au client.",
      "Si c'est impossible : remboursez le client.",
    ],
  },
  INSURER_NO_ANSWER: {
    problem: "LE CLIENT A PAYÉ, mais CoverEdge n'a pas répondu clairement. Le contrat existe peut-être.",
    todo: [
      "Vérifiez D'ABORD chez CoverEdge si le contrat existe.",
      "S'il existe : écrivez son numéro dans « externalPolicyId », puis mettez « status » à CONTRACT_ISSUED. Le site enverra l'email au client.",
      "S'il n'existe pas : mettez « status » à PAID. Le site refera la demande.",
    ],
  },
  EMAIL_NOT_SENT: {
    problem: "Le contrat existe, mais l'email n'a pas pu être envoyé au client.",
    todo: [
      "Vérifiez l'adresse email du client et envoyez-lui son contrat.",
      "Le site continue aussi d'essayer.",
    ],
  },
};

const UNKNOWN_ALERT = {
  problem: "Cette commande demande une vérification.",
  todo: ["Vérifiez le paiement chez Smobilpay et le contrat chez CoverEdge."],
};

/** Alert sent to the team. Contains no passport number. */
export function buildTeamAlert(
  order: Pick<
    TravelOrderRecord,
    | "id"
    | "ptn"
    | "amount"
    | "channel"
    | "paymentPhone"
    | "planName"
    | "destination"
    | "externalPolicyId"
    | "createdAt"
    | "subscriptionRequest"
  >,
  reason: string,
): EmailContent {
  const alert = ALERTS[reason] ?? UNKNOWN_ALERT;
  const holder = order.subscriptionRequest.policy_holder[0];
  return {
    subject: `[À TRAITER] Assurance voyage - commande ${order.id}`,
    text: [
      alert.problem,
      "",
      `Commande : ${order.id}`,
      `Référence Smobilpay (PTN) : ${order.ptn ?? "aucune"}`,
      `Montant : ${order.amount} FCFA`,
      `Moyen de paiement : ${order.channel === "om" ? "Orange Money" : "MTN Mobile Money"}`,
      `Téléphone qui paie : ${order.paymentPhone}`,
      `Client : ${holder ? `${holder.first_name} ${holder.last_name} (${holder.email})` : "inconnu"}`,
      `Formule : ${order.planName} - ${order.destination}`,
      `Numéro de contrat : ${order.externalPolicyId ?? "aucun"}`,
      `Date : ${order.createdAt.toISOString().slice(0, 16).replace("T", " ")} (UTC)`,
      "",
      "À faire :",
      ...alert.todo.map((line, index) => `${index + 1}. ${line}`),
      "",
      "Pour modifier la commande : Supabase > Table Editor > TravelOrder > ligne dont « id » est le numéro de commande.",
    ].join("\n"),
  };
}
