import "server-only";

import { cookies } from "next/headers";
import { getServerSession } from "next-auth";

import { authOptions } from "@/auth";
import { EVO_QUOTE_SESSION_COOKIE } from "@/lib/constants/cookies";
import { prisma } from "@/lib/prisma";
import { peekTravelQuoteSession } from "@/lib/server/travel-quote-cache";
import { readTravelQuoteOffer } from "@/lib/travel/evo-quote-response";

/** True when the signed-in customer owns this contract. */
export async function ownsTravelPolicy(policyId: string): Promise<boolean> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return false;
  const policy = await prisma.policy.findFirst({
    where: { externalPolicyId: policyId, userId: session.user.id },
    select: { id: true },
  });
  return policy != null;
}

/**
 * True when this browser just bought the contract. The proof is the secret id
 * of the quote, kept in a cookie that expires.
 */
export async function justBoughtTravelPolicy(policyId: string): Promise<boolean> {
  const order = await prisma.travelOrder.findUnique({
    where: { externalPolicyId: policyId },
    select: { quoteCode: true },
  });
  if (!order) return false;

  const sessionId = (await cookies()).get(EVO_QUOTE_SESSION_COOKIE)?.value;
  const quote = sessionId ? await peekTravelQuoteSession(sessionId) : null;
  if (!quote) return false;
  return quote.products.some(
    (_, index) => readTravelQuoteOffer(quote, index)?.quoteCode === order.quoteCode,
  );
}
