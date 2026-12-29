import "server-only";

import { prisma } from "@/lib/prisma";

import type { ExistingAccount } from "./request-sign-up";

/** Finds an account whatever the case its email was saved with. */
export async function findAccount(email: string): Promise<ExistingAccount | null> {
  const users = await prisma.user.findMany({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { email: true, passwordHash: true, isGuest: true },
  });
  // That search reads "_" as "any character", so the address is compared again.
  const user = users.find((candidate) => candidate.email?.toLowerCase() === email);
  if (!user?.email) return null;
  return { email: user.email, canSignIn: user.passwordHash !== null && !user.isGuest };
}
