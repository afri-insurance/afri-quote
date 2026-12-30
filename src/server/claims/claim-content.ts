import type { ClaimTextField } from "@/lib/claims/claim-form-data";
import type { Row } from "@/server/email/email-layout";

export type ClaimTexts = Record<ClaimTextField, string>;

export const CLAIM_TITLE = "Déclaration de sinistre — Automobile";

const NOT_GIVEN = "non renseigné";

/** What the PDF and the email show. */
export interface ClaimContent {
  insuredName: string;
  /** Day the declaration was received, e.g. "30/12/2026". */
  receivedOn: string;
  sections: { title: string; rows: Row[] }[];
  /** Short version, for the email. */
  summary: Row[];
  /** Which files were attached. */
  files: Row[];
  /** Files that the team did not get. */
  omittedFiles: string[];
}

const SECTIONS: { title: string; fields: Partial<Record<ClaimTextField, string>> }[] = [
  { title: "Déclarant", fields: { contactPhone: "Téléphone", contactEmail: "E-mail" } },
  {
    title: "Sinistre",
    fields: {
      insuredName: "Nom de l'assuré",
      incidentDate: "Date de survenance",
      incidentPlace: "Lieu de survenance",
      vehiclePlate: "Immatriculation du véhicule assuré",
      policyNumber: "N° de police d'assurance",
      insuranceCertificateNumber: "N° d'attestation d'assurance",
      coverageStart: "Couverture - effet",
      coverageEnd: "Couverture - échéance",
      circumstances: "Circonstances de l'accident",
    },
  },
  {
    title: "Partie adverse",
    fields: {
      adverseName: "Nom",
      adversePlate: "Immatriculation",
      adverseInsurer: "Assureur adverse",
    },
  },
  {
    title: "Dommages",
    fields: {
      damageInsuredVehicle: "Véhicule assuré",
      damageAdverseVehicle: "Véhicule adverse",
    },
  },
  {
    title: "Victimes",
    fields: { injuredCount: "Nombre de blessés", deceasedCount: "Nombre de décès" },
  },
];

const SUMMARY_FIELDS: readonly ClaimTextField[] = [
  "insuredName",
  "contactPhone",
  "contactEmail",
  "incidentDate",
  "incidentPlace",
  "vehiclePlate",
  "policyNumber",
  "adverseInsurer",
  "injuredCount",
  "deceasedCount",
];

export const CLAIM_TEXT_FIELDS = SECTIONS.flatMap(({ fields }) =>
  Object.keys(fields),
) as ClaimTextField[];

/** "2026-12-30" -> "30/12/2026". Any other text stays as it is. */
export function formatDay(value: string): string {
  return value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");
}

export function buildClaimContent(
  texts: ClaimTexts,
  details: Pick<ClaimContent, "receivedOn" | "files" | "omittedFiles">,
): ClaimContent {
  const sections = SECTIONS.map(({ title, fields }) => ({
    title,
    rows: Object.entries(fields).map(
      ([field, label]): Row => [label, formatDay(texts[field as ClaimTextField]) || NOT_GIVEN],
    ),
  }));
  const labels: Partial<Record<ClaimTextField, string>> = Object.assign(
    {},
    ...SECTIONS.map(({ fields }) => fields),
  );
  return {
    ...details,
    insuredName: texts.insuredName,
    sections,
    summary: SUMMARY_FIELDS.map((field): Row => [
      labels[field] ?? field,
      formatDay(texts[field]) || NOT_GIVEN,
    ]),
  };
}
