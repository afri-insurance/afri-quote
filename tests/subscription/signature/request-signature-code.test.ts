import { describe, expect, it } from "vitest";

import { SIGNATURE_CONSENTS } from "@/lib/subscription/signature-consents";
import type { BuildReviewResult } from "@/server/subscription/review/build-review";
import {
  buildSignatureSms,
  requestSignatureCode,
  type NewSignatureChallenge,
} from "@/server/subscription/signature/request-signature-code";
import { hashSignatureCode } from "@/server/subscription/signature/signature-code";

const SECRET = "test-secret-0123456789abcdef0123456789";
const NOW = new Date("2026-12-20T10:00:00Z");
const ALL_CONSENTS = SIGNATURE_CONSENTS.map((consent) => consent.id);

const READY: BuildReviewResult = {
  ok: true,
  review: {
    subscriptionId: "sub-1",
    productId: "hemle",
    productName: "Afri Hemlé",
    selection: [],
    premiumAmount: 4500,
    persons: [
      {
        role: "POLICYHOLDER",
        firstName: "Awa",
        lastName: "Mballa",
        birthDate: "1990-05-12",
        birthPlace: "Douala",
        phone: "+237690123456",
        idDocumentNumber: "AB12345",
        taxId: "P0123456",
        address: "Rue 12, Akwa, Douala",
        occupation: "Commerçante",
      },
    ],
    beneficiaries: [],
    documents: { proposalVersion: "proposal-1", generalTermsVersion: "terms-1" },
    signaturePhoneMasked: "+237 6•• •• •• 56",
  },
};

/** Subscription "sub-1" belongs to "owner". */
function createFake(options: {
  signedInUserId?: string | null;
  review?: BuildReviewResult;
  sentAt?: Date[];
  smsFails?: boolean;
} = {}) {
  const created: NewSignatureChallenge[] = [];
  const sms: { to: string; text: string }[] = [];
  return {
    created,
    sms,
    dependencies: {
      getSignedInUserId: async () =>
        options.signedInUserId === undefined ? "owner" : options.signedInUserId,
      loadOwnedReview: async (subscriptionId: string, userId: string) =>
        subscriptionId === "sub-1" && userId === "owner" ? (options.review ?? READY) : null,
      store: {
        listSentAt: async () => options.sentAt ?? [],
        create: async (challenge: NewSignatureChallenge) => {
          created.push(challenge);
        },
      },
      sendSms: async (message: { to: string; text: string }) => {
        if (options.smsFails) throw new Error("provider down");
        sms.push(message);
      },
      newChallengeId: () => "chal-1",
      generateCode: () => "042719",
      now: () => NOW,
      secret: SECRET,
    },
  };
}

const request = (fake: ReturnType<typeof createFake>, input = {}) =>
  requestSignatureCode(fake.dependencies, {
    subscriptionId: "sub-1",
    consents: ALL_CONSENTS,
    ...input,
  });

describe("requestSignatureCode", () => {
  it("saves only a hash and sends the code to the policyholder", async () => {
    const fake = createFake();

    expect(await request(fake)).toEqual({
      ok: true,
      phoneMasked: "+237 6•• •• •• 56",
      expiresInSeconds: 300,
    });
    expect(fake.created).toEqual([
      {
        id: "chal-1",
        subscriptionId: "sub-1",
        codeHash: hashSignatureCode("042719", "chal-1", SECRET),
        phone: "+237690123456",
        expiresAt: new Date("2026-12-20T10:05:00Z"),
      },
    ]);
    expect(JSON.stringify(fake.created)).not.toContain("042719");
    expect(fake.sms).toEqual([{ to: "+237690123456", text: buildSignatureSms("042719") }]);
  });

  it("refuses a visitor who is not signed in", async () => {
    const fake = createFake({ signedInUserId: null });
    expect(await request(fake)).toEqual({ ok: false, error: "NOT_SIGNED_IN" });
    expect(fake.sms).toHaveLength(0);
  });

  it.each([
    ["someone else's subscription", { subscriptionId: "sub-2" }],
    ["an id that is not text", { subscriptionId: 42 }],
    ["an id that is too long", { subscriptionId: "x".repeat(192) }],
  ])("answers NOT_FOUND for %s", async (_label, input) => {
    const fake = createFake();
    expect(await request(fake, input)).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(fake.created).toHaveLength(0);
  });

  it("refuses a subscription that is not ready to sign", async () => {
    const fake = createFake({ review: { ok: false, error: "NOT_READY" } });
    expect(await request(fake)).toEqual({ ok: false, error: "NOT_READY" });
  });

  it.each([
    ["no consents", []],
    ["a missing consent", ALL_CONSENTS.slice(1)],
    ["a repeated consent", [ALL_CONSENTS[0], ALL_CONSENTS[0], ALL_CONSENTS[1]]],
    ["something that is not a list", "ACCURACY"],
  ])("refuses %s", async (_label, consents) => {
    const fake = createFake();
    expect(await request(fake, { consents })).toEqual({
      ok: false,
      error: "CONSENTS_REQUIRED",
    });
    expect(fake.sms).toHaveLength(0);
  });

  it("asks to wait when a code was sent less than a minute ago", async () => {
    const fake = createFake({ sentAt: [new Date(NOW.getTime() - 20_000)] });
    expect(await request(fake)).toEqual({
      ok: false,
      error: "TOO_MANY_REQUESTS",
      retryAfterSeconds: 40,
    });
    expect(fake.created).toHaveLength(0);
  });

  it("reports a failed SMS", async () => {
    const fake = createFake({ smsFails: true });
    expect(await request(fake)).toEqual({ ok: false, error: "SMS_FAILED" });
  });
});