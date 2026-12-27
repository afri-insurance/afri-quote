import "server-only";

import crypto from "crypto";

import { prisma } from "@/lib/prisma";

interface PasswordLinkOptions {
  validityMs: number;
  /** Extra parameters for the password page. */
  params?: Record<string, string>;
}

/**
 * One-time link to the page where the customer chooses a password. Receiving
 * it proves that the address is theirs. It replaces any earlier link.
 */
export async function createPasswordLink(
  email: string,
  { validityMs, params = {} }: PasswordLinkOptions,
): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");

  await prisma.passwordResetToken.deleteMany({ where: { email } });
  await prisma.passwordResetToken.create({
    data: { email, token, expires: new Date(Date.now() + validityMs) },
  });

  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  return `${baseUrl}/auth/reset-password?${new URLSearchParams({ token, ...params }).toString()}`;
}
