import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  user: { upsert: vi.fn(), findMany: vi.fn() },
  policy: { findFirst: vi.fn() },
  passwordResetToken: {
    findUnique: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
  },
  $transaction: vi.fn(),
}));
const sendMail = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));
vi.mock("@/lib/travel/fetch-policy-contract-for-email", () => ({
  fetchPolicyContractEmailAttachments: async () => [],
}));

import { resetUserPassword } from "@/actions/password-reset.actions";
import { findAccount } from "@/server/auth/find-account";
import type { TravelOrderRecord } from "@/server/travel/process-travel-order";
import { sendTravelContractEmail } from "@/server/travel/travel-mailer";

const EMAIL = "client@example.com";

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NEXTAUTH_URL", "https://example.com");
});

describe("resetUserPassword", () => {
  it("creates the account of a new customer, with a hashed password", async () => {
    db.passwordResetToken.findUnique.mockResolvedValue({
      email: EMAIL,
      expires: new Date(Date.now() + 1000),
    });
    expect((await resetUserPassword("TOKEN", "long-password")).ok).toBe(true);

    const { where, create, update } = db.user.upsert.mock.calls[0][0];
    expect(where).toEqual({ email: EMAIL });
    expect(create).toMatchObject({ email: EMAIL, isGuest: false });
    expect(create.emailVerified).toBeInstanceOf(Date);
    expect(await bcrypt.compare("long-password", create.passwordHash)).toBe(true);
    expect(update).toEqual({ passwordHash: create.passwordHash, isGuest: false });
    expect(db.passwordResetToken.delete).toHaveBeenCalledOnce();
  });

  it.each([null, { email: EMAIL, expires: new Date(0) }])(
    "creates nothing with an unknown or expired link",
    async (record) => {
      db.passwordResetToken.findUnique.mockResolvedValue(record);
      expect((await resetUserPassword("TOKEN", "long-password")).ok).toBe(false);
      expect(db.user.upsert).not.toHaveBeenCalled();
    },
  );
});

describe("findAccount", () => {
  it("does not mistake a look-alike address for this one", async () => {
    db.user.findMany.mockResolvedValue([
      { email: "aXb@example.com", passwordHash: "hash", isGuest: false },
    ]);
    expect(await findAccount("a_b@example.com")).toBeNull();
  });
});

describe("link of the travel contract email", () => {
  const order = {
    externalPolicyId: "777",
    subscriptionRequest: {
      policy_holder: [{ first_name: "Test", last_name: "Customer", email: EMAIL }],
      beneficiaries: [],
    },
  } as unknown as TravelOrderRecord;

  beforeEach(() => {
    db.user.upsert.mockResolvedValue({ id: "USER" });
    db.policy.findFirst.mockResolvedValue({ id: "1" });
  });

  it("lets a new customer choose a password", async () => {
    db.user.findMany.mockResolvedValue([{ email: EMAIL, passwordHash: null, isGuest: true }]);
    await sendTravelContractEmail(order);
    const { token } = db.passwordResetToken.create.mock.calls[0][0].data;
    expect(sendMail.mock.calls[0][0].text).toContain(
      `https://example.com/auth/reset-password?token=${token}`,
    );
  });

  it("sends a customer who has a password to the customer space", async () => {
    db.user.findMany.mockResolvedValue([{ email: EMAIL, passwordHash: "hash", isGuest: false }]);
    await sendTravelContractEmail(order);
    expect(sendMail.mock.calls[0][0].text).toContain("https://example.com/dashboard");
    expect(db.passwordResetToken.create).not.toHaveBeenCalled();
  });
});
