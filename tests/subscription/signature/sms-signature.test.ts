import { expect, it } from "vitest";

import { SMS_SIGNATURE_ENABLED } from "@/server/subscription/signature/sms-signature";

it("keeps the SMS signature off until an SMS provider is chosen", () => {
  expect(SMS_SIGNATURE_ENABLED).toBe(false);
});
