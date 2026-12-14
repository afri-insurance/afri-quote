/** Page shown after sign-in when no valid return address is given. */
export const DEFAULT_CALLBACK_URL = "/dashboard";

/**
 * Returns the address to go back to after sign-in, only if it is a page
 * of this website. Anything else (other website, odd format) gives the
 * default page, so a link can never send a customer to a fake site.
 */
export function getSafeCallbackUrl(raw: string | null | undefined): string {
  if (
    typeof raw !== "string" ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.includes("\\")
  ) {
    return DEFAULT_CALLBACK_URL;
  }
  return raw;
}