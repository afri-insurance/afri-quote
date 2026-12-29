import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";

/** Outside "public": these files are only served to signed-in customers. */
const FOLDER = path.join(process.cwd(), "documents/general-terms");

/** No dot and no slash: a version can never lead to another folder. */
const VERSION_PATTERN = /^[a-z0-9-]{1,80}$/;

export const GENERAL_TERMS_FILENAME = "conditions-generales.pdf";

/** The PDF of a version, old ones included, or null if there is none. */
export async function readGeneralTerms(version: string): Promise<Buffer | null> {
  if (!VERSION_PATTERN.test(version)) {
    return null;
  }
  try {
    return await readFile(path.join(FOLDER, `${version}.pdf`));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
}
