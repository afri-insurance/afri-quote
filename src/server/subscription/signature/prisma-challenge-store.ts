import "server-only";

import { prisma } from "@/lib/prisma";

import type { SignatureChallengeStore } from "./request-signature-code";

/** Signature codes store backed by the database. */
export const prismaChallengeStore: SignatureChallengeStore = {
  async listSentAt(subscriptionId, since) {
    const challenges = await prisma.signatureChallenge.findMany({
      where: { subscriptionId, createdAt: { gte: since } },
      select: { createdAt: true },
    });
    return challenges.map((challenge) => challenge.createdAt);
  },

  async create(challenge) {
    await prisma.signatureChallenge.create({ data: challenge });
  },
};