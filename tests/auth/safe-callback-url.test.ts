import { describe, expect, it } from "vitest";

import {
  DEFAULT_CALLBACK_URL,
  getSafeCallbackUrl,
} from "@/lib/auth/safe-callback-url";

describe("getSafeCallbackUrl", () => {
  it.each(["/hemle?step=devis&hlform=CAPI", "/dashboard", "/"])(
    "keeps a page of this website: %s",
    (url) => {
      expect(getSafeCallbackUrl(url)).toBe(url);
    },
  );

  it.each([
    null,
    undefined,
    "",
    "https://fake-afri-insurance.com",
    "//fake-afri-insurance.com",
    "/\\fake-afri-insurance.com",
    "javascript:alert(1)",
    "hemle",
  ])("replaces an unsafe address (%s) with the default page", (url) => {
    expect(getSafeCallbackUrl(url)).toBe(DEFAULT_CALLBACK_URL);
  });
});