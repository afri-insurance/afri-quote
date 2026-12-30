/**
 * Total size of the files sent with a declaration. Vercel refuses any request
 * above 4.5 MB before our code runs: the text needs the rest.
 */
export const MAX_CLAIM_FILES_BYTES = 4 * 1024 * 1024;

/** Accepted files, with the extension we give them ourselves. */
export const CLAIM_FILE_EXTENSIONS: Readonly<Record<string, string>> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
};

/** HEIC is left out on purpose: iPhones then send their photos as JPEG. */
export const CLAIM_PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";
export const CLAIM_DOCUMENT_ACCEPT = `${CLAIM_PHOTO_ACCEPT},application/pdf`;

/** Optional documents, with the name we give to each file. */
export const CLAIM_DOCUMENTS = [
  { field: "amicableReport", label: "Constat amiable", fileName: "constat" },
  { field: "vehicleRegistration", label: "Carte grise", fileName: "carte-grise" },
] as const;

/** Keeps the files that can be sent, in order, and names the others. */
export function selectClaimFiles<T extends { file: File; label: string }>(
  items: readonly T[],
): { kept: T[]; omitted: string[] } {
  const kept: T[] = [];
  const omitted: string[] = [];
  let total = 0;
  for (const item of items) {
    const { type, size } = item.file;
    if (Object.hasOwn(CLAIM_FILE_EXTENSIONS, type) && total + size <= MAX_CLAIM_FILES_BYTES) {
      kept.push(item);
      total += size;
    } else {
      omitted.push(item.label);
    }
  }
  return { kept, omitted };
}
