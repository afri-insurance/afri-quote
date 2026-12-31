import type {
  PersonErrorCode,
  PersonField,
} from "@/server/subscription/persons/validate-persons";
import type {
  AgeRange,
  InsuredRole,
} from "@/server/subscription/products/types";

/** Title of each person's block in the form. */
const ROLE_TITLES: Record<InsuredRole, string> = {
  POLICYHOLDER: "Assuré principal (vous)",
  SPOUSE: "Conjoint(e)",
  PARENT: "Parent (père, mère ou beau-parent)",
  CHILD: "Enfant",
};

/** Message shown to the customer for each error code. */
const ERROR_MESSAGES: Record<PersonErrorCode, string> = {
  INVALID_FORM: "Le formulaire n'est pas valide. Merci de recharger la page.",
  MISSING_PERSON: "Merci de renseigner cette personne.",
  UNEXPECTED_PERSON: "Cette personne n'est pas couverte par votre formule.",
  DUPLICATE_PERSON: "Cette personne est renseignée deux fois.",
  INVALID_NAME:
    "Lettres uniquement (accents, espaces, tirets et apostrophes acceptés).",
  INVALID_BIRTH_DATE: "Date de naissance invalide.",
  INVALID_BIRTH_PLACE: "Merci d'indiquer le lieu de naissance (ex. Douala).",
  AGE_OUT_OF_RANGE: "Âge non accepté à la souscription.",
  INVALID_PHONE: "Numéro mobile camerounais attendu (ex. 6 90 12 34 56).",
  INVALID_ID_DOCUMENT:
    "Numéro de CNI ou de passeport invalide (lettres et chiffres).",
  INVALID_TAX_ID: "NIU invalide (lettres et chiffres). Laissez vide si vous n'en avez pas.",
  INVALID_ADDRESS: "Merci d'indiquer votre adresse (ex. Rue 1234, Akwa, Douala).",
  INVALID_OCCUPATION: "Merci d'indiquer votre profession (ex. commerçante).",
};

/** `beneficiaryRole`: see ProductConfig. */
export function roleTitle(role: InsuredRole, beneficiaryRole?: InsuredRole): string {
  return role === beneficiaryRole ? `${ROLE_TITLES[role]} bénéficiaire` : ROLE_TITLES[role];
}

/** `ageHint`: ages accepted for this person, added to the message about the age. */
export function personErrorMessage(
  code: PersonErrorCode,
  ageHint: string | null = null,
): string {
  const message = ERROR_MESSAGES[code];
  return code === "AGE_OUT_OF_RANGE" && ageHint ? `${message} ${ageHint}.` : message;
}

/** Hint under the birth date, e.g. "Entre 18 et 65 ans". */
export function ageHint(range: AgeRange | undefined): string | null {
  if (!range) {
    return null;
  }
  // One age only: the price of the quote was computed for it.
  if (range.min === range.max) {
    return `${range.min} ans, comme dans votre devis (sinon, refaites le devis)`;
  }
  return range.min === 0
    ? `Moins de ${range.max + 1} ans`
    : `Entre ${range.min} et ${range.max} ans`;
}

/** Fields shown for a role: contact details and ID numbers for the policyholder only. */
export function fieldsForRole(role: InsuredRole): PersonField[] {
  return role === "POLICYHOLDER"
    ? [
        "firstName",
        "lastName",
        "birthDate",
        "birthPlace",
        "idDocumentNumber",
        "taxId",
        "address",
        "occupation",
        "phone",
      ]
    : ["firstName", "lastName", "birthDate", "birthPlace"];
}