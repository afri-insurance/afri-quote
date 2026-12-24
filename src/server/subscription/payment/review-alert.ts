import type { PaymentRecord } from "./process-payment";

export interface AlertEmail {
  subject: string;
  text: string;
}

const NEVER_PAY_TWICE = "Ne demandez pas au client de payer une deuxième fois avant cette vérification.";
const REPORT_RESULT =
  "Transmettez le résultat à l'équipe technique : elle mettra le paiement à jour dans le système.";

/** What happened and what the team must check, for each reason. */
const ALERTS: Record<string, { problem: string; check: string }> = {
  TOO_LONG: {
    problem: "Le paiement n'est toujours pas confirmé après 30 minutes.",
    check: "Cherchez la transaction dans votre espace Smobilpay : le client a-t-il payé ?",
  },
  AMOUNT_MISMATCH: {
    problem: "Le montant payé est inférieur au montant demandé, ou il est illisible.",
    check: "Vérifiez le montant réellement payé dans votre espace Smobilpay.",
  },
  REFERENCE_MISMATCH: {
    problem: "Smobilpay annonce un paiement réussi, mais avec une autre référence que la nôtre.",
    check: "Cherchez le paiement de ce client dans votre espace Smobilpay (téléphone, montant, date).",
  },
};

const UNKNOWN_ALERT = {
  problem: "Ce paiement demande une vérification.",
  check: "Vérifiez le paiement dans votre espace Smobilpay.",
};

/** Alert for the staff mailbox. The only personal data is the phone that pays. */
export function buildReviewAlert(payment: PaymentRecord): AlertEmail {
  const alert = ALERTS[payment.reviewReason ?? ""] ?? UNKNOWN_ALERT;
  return {
    subject: `[À VÉRIFIER] Souscription en ligne - paiement ${payment.paymentId}`,
    text: [
      alert.problem,
      "",
      `Motif : ${payment.reviewReason ?? "inconnu"}`,
      `Souscription : ${payment.subscriptionId}`,
      `Paiement : ${payment.paymentId}`,
      `Référence Smobilpay (PTN) : ${payment.ptn ?? "aucune"}`,
      `Montant demandé : ${payment.amount} FCFA`,
      `Moyen de paiement : ${payment.channel === "om" ? "Orange Money" : "MTN Mobile Money"}`,
      `Téléphone qui paie : ${payment.paymentPhone}`,
      `Date : ${payment.createdAt.toISOString().slice(0, 16).replace("T", " ")} (UTC)`,
      "",
      "À faire :",
      `1. ${alert.check}`,
      `2. ${NEVER_PAY_TWICE}`,
      `3. ${REPORT_RESULT}`,
    ].join("\n"),
  };
}

export interface SendReviewAlertDependencies {
  /** Staff mailbox. Without it, the alerts are turned off. */
  to: string | null;
  sendMail: (email: AlertEmail & { to: string }) => Promise<void>;
  /** Technical message for the server logs. Never contains personal data. */
  log: (message: string) => void;
}

/**
 * Sends the alert to the staff mailbox. The mailbox does not exist yet:
 * without an address nothing is sent, and the payment stays "not alerted" so
 * that its alert is sent once the address is set. Returns true if sent.
 */
export async function sendReviewAlert(
  { to, sendMail, log }: SendReviewAlertDependencies,
  payment: PaymentRecord,
): Promise<boolean> {
  if (!to) {
    log(
      `[subscription] Payment ${payment.paymentId}: must be checked by a person, but no alert address is set.`,
    );
    return false;
  }
  await sendMail({ to, ...buildReviewAlert(payment) });
  return true;
}
