import { describe, expect, it } from "vitest";

import {
  SIGNATURE_CONSENTS,
  SIGNATURE_CONSENTS_VERSION,
} from "@/lib/subscription/signature-consents";
import type { BuildReviewResult } from "@/server/subscription/review/build-review";
import { computeReviewHash } from "@/server/subscription/review/review-hash";
import {
  signSubscription,
  type CompletedSignature,
  type LatestChallenge,
} from "@/server/subscription/signature/sign-subscription";
import {
  hashSignatureCode,
  SIGNATURE_CODE_MAX_ATTEMPTS,
} from "@/server/subscription/signature/signature-code";

const SECRET = "test-secret-0123456789abcdef0123456789";
const NOW = new Date("2026-12-20T10:00:00Z");
const PHONE = "+237690123456";
const ALL_CONSENTS = SIGNATURE_CONSENTS.map((consent) => consent.id);

const READY: Extract<BuildReviewResult, { ok: true }> = {
  ok: true,
  review: {
    subscriptionId: "sub-1",
    productId: "hemle",
    productName: "Afri Hemlé",
    selection: [{ label: "Formule", value: "Capi" }],
    premiumAmount: 4500,
    persons: [
      {
        role: "POLICYHOLDER",
        firstName: "Awa",
        lastName: "Mballa",
        birthDate: "1990-05-12",
        birthPlace: "Douala",
        phone: PHONE,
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
const REVIEW_HASH = computeReviewHash(READY.review, SIGNATURE_CONSENTS_VERSION);

function challenge(overrides: Partial<LatestChallenge> = {}): LatestChallenge {
  return {
    id: "chal-1",
    codeHash: hashSignatureCode("042719", "chal-1", SECRET),
    expiresAt: new Date(NOW.getTime() + 60_000),
    attempts: 0,
    consumedAt: null,
    phone: PHONE,
    ...overrides,
  };
}

/** Subscription "sub-1" belongs to "owner". */
function createFake(options: {
  signedInUserId?: string | null;
  review?: BuildReviewResult;
  challenge?: LatestChallenge | null;
  conflict?: boolean;
  method?: "SMS" | "SIMPLE";
} = {}) {
  const failedAttempts: string[] = [];
  const completed: CompletedSignature[] = [];
  return {
    failedAttempts,
    completed,
    dependencies: {
      getSignedInUserId: async () =>
        options.signedInUserId === undefined ? "owner" : options.signedInUserId,
      loadOwnedReview: async (subscriptionId: string, userId: string) =>
        subscriptionId === "sub-1" && userId === "owner" ? (options.review ?? READY) : null,
      store: {
        findLatestChallenge: async () =>
          options.challenge === undefined ? challenge() : options.challenge,
        recordFailedAttempt: async (challengeId: string) => {
          failedAttempts.push(challengeId);
        },
        completeSignature: async (signature: CompletedSignature) => {
          if (options.conflict) return false;
          completed.push(signature);
          return true;
        },
      },
      now: () => NOW,
      verification:
        options.method === "SIMPLE"
          ? ({ method: "SIMPLE" } as const)
          : ({ method: "SMS", secret: SECRET } as const),
      ipAddress: "102.244.1.2",
    },
  };
}

const sign = (fake: ReturnType<typeof createFake>, input = {}) =>
  signSubscription(fake.dependencies, {
    subscriptionId: "sub-1",
    code: "042719",
    consents: ALL_CONSENTS,
    reviewHash: REVIEW_HASH,
    ...input,
  });

describe("signSubscription", () => {
  it("signs with the right code and saves the proof", async () => {
    const fake = createFake();

    expect(await sign(fake)).toEqual({ ok: true });
    expect(fake.completed).toEqual([
      {
        subscriptionId: "sub-1",
        userId: "owner",
        method: "SMS",
        challengeId: "chal-1",
        phone: PHONE,
        signerName: "Awa Mballa",
        ipAddress: "102.244.1.2",
        documentVersion: "proposal-1",
        generalTermsVersion: "terms-1",
        consentsVersion: SIGNATURE_CONSENTS_VERSION,
        acceptedConsents: ALL_CONSENTS,
        contentHash: REVIEW_HASH,
      },
    ]);
  });

  it("refuses a visitor who is not signed in", async () => {
    const fake = createFake({ signedInUserId: null });
    expect(await sign(fake)).toEqual({ ok: false, error: "NOT_SIGNED_IN" });
  });

  it.each([
    ["someone else's subscription", { subscriptionId: "sub-2" }],
    ["an id that is not text", { subscriptionId: ["sub-1"] }],
  ])("answers NOT_FOUND for %s", async (_label, input) => {
    expect(await sign(createFake(), input)).toEqual({ ok: false, error: "NOT_FOUND" });
  });

  it("refuses a subscription that is not ready (e.g. already signed)", async () => {
    const fake = createFake({ review: { ok: false, error: "NOT_READY" } });
    expect(await sign(fake)).toEqual({ ok: false, error: "NOT_READY" });
  });

  it("refuses when a consent is missing", async () => {
    const fake = createFake();
    expect(await sign(fake, { consents: ALL_CONSENTS.slice(1) })).toEqual({
      ok: false,
      error: "CONSENTS_REQUIRED",
    });
  });

  it("refuses to sign if the data changed since the page was shown", async () => {
    const fake = createFake();
    expect(await sign(fake, { reviewHash: "0".repeat(64) })).toEqual({
      ok: false,
      error: "REVIEW_CHANGED",
    });
    expect(fake.completed).toHaveLength(0);
  });

  it("asks for a code when none was sent", async () => {
    expect(await sign(createFake({ challenge: null }))).toEqual({ ok: false, error: "NO_CODE" });
  });

  it("asks for a new code when the phone changed after sending", async () => {
    const fake = createFake({ challenge: challenge({ phone: "+237677000000" }) });
    expect(await sign(fake)).toEqual({ ok: false, error: "NO_CODE" });
  });

  it("counts a wrong code and tells how many attempts are left", async () => {
    const fake = createFake();
    expect(await sign(fake, { code: "000000" })).toEqual({
      ok: false,
      error: "WRONG_CODE",
      attemptsLeft: SIGNATURE_CODE_MAX_ATTEMPTS - 1,
    });
    expect(fake.failedAttempts).toEqual(["chal-1"]);
    expect(fake.completed).toHaveLength(0);
  });

  it("does not count a badly typed code", async () => {
    const fake = createFake();
    expect(await sign(fake, { code: "12a4" })).toEqual({ ok: false, error: "INVALID_FORMAT" });
    expect(fake.failedAttempts).toHaveLength(0);
  });

  it.each([
    ["an expired code", challenge({ expiresAt: NOW }), "EXPIRED"],
    ["a locked code", challenge({ attempts: SIGNATURE_CODE_MAX_ATTEMPTS }), "LOCKED"],
    ["a used code", challenge({ consumedAt: NOW }), "USED"],
  ])("refuses %s even if it is right", async (_label, state, error) => {
    const fake = createFake({ challenge: state });
    expect(await sign(fake)).toEqual({ ok: false, error });
    expect(fake.completed).toHaveLength(0);
  });

  it("never signs without a code while the SMS signature is on", async () => {
    const fake = createFake();
    expect(await sign(fake, { code: undefined })).toEqual({ ok: false, error: "INVALID_FORMAT" });
    expect(fake.completed).toHaveLength(0);
  });

  it("reports a conflict when the database refuses the signature", async () => {
    expect(await sign(createFake({ conflict: true }))).toEqual({ ok: false, error: "CONFLICT" });
  });
});

describe("signSubscription with one click (SMS signature off)", () => {
  const simple = (options = {}) => createFake({ method: "SIMPLE", challenge: null, ...options });

  it("signs without a code and saves the same proof", async () => {
    const fake = simple();
    expect(await sign(fake, { code: undefined })).toEqual({ ok: true });
    expect(fake.completed).toEqual([
      {
        subscriptionId: "sub-1",
        userId: "owner",
        method: "SIMPLE",
        challengeId: null,
        phone: PHONE,
        signerName: "Awa Mballa",
        ipAddress: "102.244.1.2",
        documentVersion: "proposal-1",
        generalTermsVersion: "terms-1",
        consentsVersion: SIGNATURE_CONSENTS_VERSION,
        acceptedConsents: ALL_CONSENTS,
        contentHash: REVIEW_HASH,
      },
    ]);
  });

  it.each([
    ["a visitor", { signedInUserId: null }, {}, "NOT_SIGNED_IN"],
    ["someone else's subscription", {}, { subscriptionId: "sub-2" }, "NOT_FOUND"],
    ["a missing consent", {}, { consents: ALL_CONSENTS.slice(1) }, "CONSENTS_REQUIRED"],
    ["changed data", {}, { reviewHash: "0".repeat(64) }, "REVIEW_CHANGED"],
    ["a second signature", { conflict: true }, {}, "CONFLICT"],
  ])("still refuses %s", async (_label, options, input, error) => {
    const fake = simple(options);
    expect(await sign(fake, input)).toEqual({ ok: false, error });
    expect(fake.completed).toHaveLength(0);
  });
});
