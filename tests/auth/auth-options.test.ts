import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findUser: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUser } } }));

import { authOptions } from "@/auth";

const USER = {
  id: "USER",
  email: "client@example.com",
  isGuest: false,
  passwordHash: bcrypt.hashSync("right-password", 4),
};

function signInWith(password: string, email = USER.email): Promise<unknown> {
  // NextAuth keeps the function we wrote under "options".
  const { authorize } = authOptions.providers[0].options as {
    authorize: (credentials: Record<string, string>) => Promise<unknown>;
  };
  return authorize({ email, password });
}

describe("sign-in", () => {
  beforeEach(() => {
    mocks.findUser.mockReset().mockResolvedValue(USER);
  });

  it("is only possible with an email and a password", () => {
    expect(authOptions.providers.map((provider) => provider.id)).toEqual(["credentials"]);
  });

  it("accepts the right password", async () => {
    expect(await signInWith("right-password")).toMatchObject({ id: "USER" });
  });

  it("accepts an email typed with capital letters", async () => {
    mocks.findUser.mockImplementation(async ({ where }) =>
      where.email === USER.email ? USER : null,
    );
    expect(await signInWith("right-password", "Client@Example.com ")).toMatchObject({
      id: "USER",
    });
  });

  it("gives the same answer for a wrong password and an unknown email", async () => {
    await expect(signInWith("wrong-password")).rejects.toThrow("Email ou mot de passe incorrect");
    mocks.findUser.mockResolvedValue(null);
    await expect(signInWith("right-password")).rejects.toThrow("Email ou mot de passe incorrect");
  });

  it("asks a customer without password to set one first", async () => {
    mocks.findUser.mockResolvedValue({ ...USER, passwordHash: null, isGuest: true });
    await expect(signInWith("right-password")).rejects.toThrow("COMPTE_FANTOME");
  });
});
