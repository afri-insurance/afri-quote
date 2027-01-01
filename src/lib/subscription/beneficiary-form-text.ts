import type { BeneficiaryErrorCode } from "@/server/subscription/beneficiaries/validate-beneficiaries";

export const BENEFICIARIES_TITLE = "Bénéficiaires (en cas de décès)";

export const SCHOOL_LABEL = "Établissement scolaire";

/** Legal notice of the contract: who receives the death benefit without a beneficiary. */
export const DEFAULT_BENEFICIARIES = "les ayants droit prévus par la loi";

/** Message shown to the customer for each error code. */
const ERROR_MESSAGES: Record<BeneficiaryErrorCode, string> = {
  INVALID_FORM: "Le formulaire n'est pas valide. Merci de recharger la page.",
  NO_BENEFICIARY: "Merci de désigner au moins un bénéficiaire.",
  INVALID_NAME:
    "Lettres uniquement (accents, espaces, tirets et apostrophes acceptés).",
  INVALID_RELATIONSHIP: "Merci d'indiquer le lien ou la qualité (ex. épouse, fils).",
  INVALID_SHARE: "Nombre entier entre 1 et 100.",
  SHARES_NOT_100: "La somme des parts doit faire 100 %.",
  INVALID_SCHOOL: "Merci d'indiquer le nom de l'école (ex. Lycée de Bonabéri).",
};

export function beneficiaryErrorMessage(code: BeneficiaryErrorCode): string {
  return ERROR_MESSAGES[code];
}
