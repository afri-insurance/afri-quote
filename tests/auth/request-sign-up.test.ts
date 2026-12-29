import { beforeEach, describe, expect, it, vi } from "vitest";

import { requestSignUp, type SignUpDependencies } from "@/server/auth/request-sign-up";

const LINK = "https://example.com/auth/reset-password?token=TOKEN&signup=1";

const findAccount = vi.fn<SignUpDependencies["findAccount"]>();
const createLink = vi.fn<SignUpDependencies["createLink"]>();
const sendMail = vi.fn<SignUpDependencies["sendMail"]>();

function signUp(email: unknown, callbackUrl: unknown = "/hemle?step=devis") {
  return requestSignUp(
    { email, callbackUrl },
    { baseUrl: "https://example.com", findAccount, createLink, sendMail },
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  findAccount.mockResolvedValue(null);
  createLink.mockResolvedValue(LINK);
});

describe("requestSignUp", () => {
  it("sends a link to a new customer and keeps the page to come back to", async () => {
    expect(await signUp("  New@Example.com ")).toBe("SENT");
    expect(createLink).toHaveBeenCalledExactlyOnceWith("new@example.com", {
      signup: "1",
      callbackUrl: "/hemle?step=devis",
    });
    const email = sendMail.mock.calls[0][0];
    expect(email.to).toBe("new@example.com");
    expect(email.text).toContain(LINK);
    expect(email.html).toContain("token=TOKEN&amp;signup=1");
  });

  it("lets a customer known from a purchase activate the account", async () => {
    findAccount.mockResolvedValue({ email: "Guest@example.com", canSignIn: false });
    expect(await signUp("guest@example.com")).toBe("SENT");
    expect(createLink.mock.calls[0][0]).toBe("Guest@example.com");
  });

  it("gives the same answer for an address already used, and tells only its owner", async () => {
    findAccount.mockResolvedValue({ email: "client@example.com", canSignIn: true });
    expect(await signUp("client@example.com")).toBe("SENT");
    expect(createLink).not.toHaveBeenCalled();
    const email = sendMail.mock.calls[0][0];
    expect(email.subject).toContain("déjà un compte");
    expect(email.text).toContain("https://example.com/auth/signin?callbackUrl=");
    expect(email.text).not.toContain("token");
  });

  it.each([null, 12, "", "client", "a@b", "two words@example.com", `${"a".repeat(190)}@b.cm`])(
    "refuses %j without sending anything",
    async (email) => {
      expect(await signUp(email)).toBe("INVALID_EMAIL");
      expect(findAccount).not.toHaveBeenCalled();
      expect(sendMail).not.toHaveBeenCalled();
    },
  );

  it.each(["https://fake.example", "//fake.example", undefined])(
    "never sends the customer to another website (%s)",
    async (callbackUrl) => {
      await requestSignUp(
        { email: "new@example.com", callbackUrl },
        { baseUrl: "https://example.com", findAccount, createLink, sendMail },
      );
      expect(createLink.mock.calls[0][1].callbackUrl).toBe("/dashboard");
    },
  );
});
