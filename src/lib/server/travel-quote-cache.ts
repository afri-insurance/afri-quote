import "server-only";

import { randomBytes } from "crypto";

import type { Prisma } from "@prisma/client";

import { EVO_COOKIE_MAX_AGE_SEC } from "@/lib/constants/cookies";
import { prisma } from "@/lib/prisma";
import type { IGetQuoteResponseDto } from "@/types/travel";

/** A saved quote lives as long as the cookie that points to it. */
const QUOTE_TTL_MS = EVO_COOKIE_MAX_AGE_SEC * 1000;

/**
 * Saves the insurer's answer in the database and returns its secret id.
 * Throws if the database is down: no quote, so no payment can start.
 */
export async function createQuoteSessionId(
  rawResponse: IGetQuoteResponseDto,
): Promise<string> {
  const id = randomBytes(24).toString("hex");
  const now = Date.now();
  await prisma.travelQuote.deleteMany({
    where: { expiresAt: { lte: new Date(now) } },
  });
  await prisma.travelQuote.create({
    data: {
      id,
      response: rawResponse as unknown as Prisma.InputJsonValue,
      expiresAt: new Date(now + QUOTE_TTL_MS),
    },
  });
  return id;
}

/** The saved quote, or null if it does not exist or has expired. */
export async function peekTravelQuoteSession(
  id: string,
): Promise<IGetQuoteResponseDto | null> {
  const quote = await prisma.travelQuote.findFirst({
    where: { id, expiresAt: { gt: new Date() } },
    select: { response: true },
  });
  return quote ? (quote.response as unknown as IGetQuoteResponseDto) : null;
}