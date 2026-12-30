import type { ClaimsDeclarationFormData } from "@/types/claims";

import { CLAIM_DOCUMENTS, MAX_CLAIM_FILES_BYTES, selectClaimFiles } from "./claim-files";
import { shrinkPhoto } from "./shrink-photo";

export type ClaimTextField = Exclude<
  keyof ClaimsDeclarationFormData,
  "photos" | "amicableReport" | "vehicleRegistration"
>;

/** At least 8 digits: the caller may use a foreign or a landline number. */
export function isClaimPhoneValid(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15;
}

/** One address only: the characters that could add another recipient are refused. */
export function isClaimEmailValid(email: string): boolean {
  return email.length <= 254 && /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]+$/.test(email);
}

/**
 * Prepares the request. Photos are made lighter only if the files are too
 * heavy; files that still do not fit are named, so that the team can ask for them.
 */
export async function buildClaimFormData(form: ClaimsDeclarationFormData): Promise<FormData> {
  const { photos, amicableReport, vehicleRegistration, ...texts } = form;
  const documents = { amicableReport, vehicleRegistration };
  // The documents come first: they are kept before the photos.
  const items: { field: string; file: File; label: string }[] = [
    ...CLAIM_DOCUMENTS.flatMap(({ field, label }) => {
      const file = documents[field];
      return file ? [{ field, file, label: `${label} (${file.name})` }] : [];
    }),
    ...photos.map((file) => ({ field: "photos", file, label: file.name })),
  ];

  const total = items.reduce((sum, { file }) => sum + file.size, 0);
  if (total > MAX_CLAIM_FILES_BYTES) {
    // One at a time: many large photos at once can exhaust a phone's memory.
    for (const item of items) {
      if (item.file.type.startsWith("image/")) item.file = await shrinkPhoto(item.file);
    }
  }

  const data = new FormData();
  for (const [field, value] of Object.entries(texts)) data.append(field, value);
  const { kept, omitted } = selectClaimFiles(items);
  for (const { field, file } of kept) data.append(field, file);
  for (const name of omitted) data.append("omittedFiles", name);
  return data;
}
