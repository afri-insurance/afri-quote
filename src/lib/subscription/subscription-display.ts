/** Steps of the subscription progress bar, shared by every subscription page. */
export const SUBSCRIPTION_STEP_LABELS = [
  "Formule",
  "Récapitulatif",
  "Informations",
  "Signature",
  "Paiement",
];

/** "1990-05-12" -> "12/05/1990". Returns the value unchanged if not a date. */
export function formatBirthDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}