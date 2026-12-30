import type { ClaimsDeclarationFormData } from "@/types/claims";

import { MAX_CLAIM_FILES_BYTES, selectClaimFiles } from "./claim-files";
import { shrinkPhoto } from "./shrink-photo";

export type ClaimTextField = Exclude<
  keyof ClaimsDeclarationFormData,
  "photos" | "insuranceCertificate"
>;

/** At least 8 digits: the caller may use a foreign or a landline number. */
export function isClaimPhoneValid(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 8 && digits.length <= 15;
}

/**
 * Prepares the request. Photos are made lighter only if the files are too
 * heavy; files that still do not fit are named, so that the team can ask for them.
 */
export async function buildClaimFormData(form: ClaimsDeclarationFormData): Promise<FormData> {
  const { photos, insuranceCertificate, ...texts } = form;
  const total = [...photos, ...(insuranceCertificate ? [insuranceCertificate] : [])].reduce(
    (sum, file) => sum + file.size,
    0,
  );
  const isTooHeavy = total > MAX_CLAIM_FILES_BYTES;
  const prepare = async (file: File) =>
    isTooHeavy && file.type.startsWith("image/") ? shrinkPhoto(file) : file;

  const items: { field: string; file: File }[] = [];
  if (insuranceCertificate) {
    items.push({ field: "insuranceCertificate", file: await prepare(insuranceCertificate) });
  }
  // One at a time: many large photos at once can exhaust a phone's memory.
  for (const photo of photos) {
    items.push({ field: "photos", file: await prepare(photo) });
  }

  const data = new FormData();
  for (const [field, value] of Object.entries(texts)) data.append(field, value);
  const { kept, omitted } = selectClaimFiles(items);
  for (const { field, file } of kept) data.append(field, file);
  for (const name of omitted) data.append("omittedFiles", name);
  return data;
}
