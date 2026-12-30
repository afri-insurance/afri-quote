import {
  CLAIM_FILE_EXTENSIONS,
  selectClaimFiles,
} from "@/lib/claims/claim-files";
import { type ClaimTextField, isClaimPhoneValid } from "@/lib/claims/claim-form-data";
import type { Email, EmailAttachment } from "@/server/email/send-mail";

type ClaimTexts = Record<ClaimTextField, string>;

const SECTIONS: { title: string; fields: Partial<Record<ClaimTextField, string>> }[] = [
  {
    title: "DÉCLARANT",
    fields: { contactPhone: "Téléphone", contactEmail: "E-mail" },
  },
  {
    title: "SINISTRE",
    fields: {
      insuredName: "Nom de l'assuré",
      incidentDate: "Date de survenance",
      incidentPlace: "Lieu de survenance",
      vehiclePlate: "Immatriculation du véhicule assuré",
      policyNumber: "N° de police d'assurance",
      insuranceCertificateNumber: "N° d'attestation d'assurance",
      coverageStart: "Couverture - effet",
      coverageEnd: "Couverture - échéance",
    },
  },
  {
    title: "PARTIE ADVERSE",
    fields: {
      adverseName: "Nom",
      adversePlate: "Immatriculation",
      adverseInsurer: "Assureur adverse",
    },
  },
  {
    title: "CIRCONSTANCES ET DOMMAGES",
    fields: {
      circumstances: "Circonstances de l'accident",
      damageInsuredVehicle: "Dommages sur le véhicule assuré",
      damageAdverseVehicle: "Dommages sur le véhicule adverse",
      injuredCount: "Nombre de blessés",
      deceasedCount: "Nombre de décès",
    },
  },
];

const REQUIRED_FIELDS = ["insuredName", "incidentDate", "incidentPlace"] as const;

const FIELDS = SECTIONS.flatMap(({ fields }) => Object.keys(fields)) as ClaimTextField[];

function readTexts(data: FormData): ClaimTexts {
  return Object.fromEntries(
    FIELDS.map((field) => {
      const value = data.get(field);
      return [field, typeof value === "string" ? value.trim() : ""];
    }),
  ) as ClaimTexts;
}

function readFiles(data: FormData, field: string): File[] {
  return data.getAll(field).filter((value): value is File => value instanceof File);
}

/** "2026-12-30" -> "30/12/2026". Any other text stays as it is. */
function formatDate(value: string): string {
  return value.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3/$2/$1");
}

export function buildClaimEmail(
  texts: ClaimTexts,
  attachments: EmailAttachment[],
  omittedFiles: string[],
): Omit<Email, "to"> {
  const sections = SECTIONS.flatMap(({ title, fields }) => [
    title,
    ...Object.entries(fields).map(
      ([field, label]) =>
        `${label} : ${formatDate(texts[field as ClaimTextField]) || "non renseigné"}`,
    ),
    "",
  ]);
  return {
    subject: `Déclaration de sinistre — ${texts.insuredName.replace(/\s+/g, " ")}`,
    text: [
      "Une déclaration de sinistre a été envoyée depuis le site.",
      "",
      ...sections,
      "PIÈCES",
      `Pièces jointes : ${attachments.map(({ filename }) => filename).join(", ") || "aucune"}`,
      ...(omittedFiles.length > 0
        ? [
            "ATTENTION : ces pièces étaient trop lourdes ou d'un format non accepté, et ne sont pas jointes. Demandez-les au déclarant :",
            ...omittedFiles.map((name) => `- ${name}`),
          ]
        : []),
    ].join("\n"),
    attachments,
  };
}

export interface SendClaimDependencies {
  /** Mailbox of the claims team, or null if it is not set. */
  to: string | null;
  sendMail: (email: Email) => Promise<void>;
  /** Name of an error for the logs, without personal data. */
  describeError: (error: unknown) => string;
  /** Technical message for the server logs. Never contains personal data. */
  logError: (message: string) => void;
}

export type SendClaimResult =
  /** `omittedFiles`: files that the team did not get. */
  | { ok: true; omittedFiles: string[] }
  | { ok: false; error: "INVALID_DATA" | "NOT_SENT" };

/**
 * Sends a claim declaration to the claims team. Nothing is saved: the customer
 * is told that it was sent only if the mail server accepted the email.
 */
export async function sendClaim(
  { to, sendMail, describeError, logError }: SendClaimDependencies,
  data: unknown,
): Promise<SendClaimResult> {
  if (!(data instanceof FormData)) {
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
    ...readFiles(data, "insuranceCertificate").map((file) => ({ file, name: "attestation" })),
    ...readFiles(data, "photos").map((file, index) => ({ file, name: `photo-${index + 1}` })),
  ]);
  const omittedFiles = [
    ...data.getAll("omittedFiles").filter((name) => typeof name === "string"),
    ...omitted,
  ];

  try {
    // The names are ours: a file can never arrive with a dangerous extension.
    const attachments = await Promise.all(
      kept.map(async ({ file, name }) => ({
        filename: `${name}.${CLAIM_FILE_EXTENSIONS[file.type]}`,
        content: Buffer.from(await file.arrayBuffer()),
        contentType: file.type,
      })),
    );
    await sendMail({ to, ...buildClaimEmail(texts, attachments, omittedFiles) });
    return { ok: true, omittedFiles };
  } catch (error) {
    logError(`[claims] A declaration was not sent. ${describeError(error)}`);
    return { ok: false, error: "NOT_SENT" };
  }
}
