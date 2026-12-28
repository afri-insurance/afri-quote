import "server-only";

import { prisma } from "@/lib/prisma";

import { statusIdOf } from "../statuses";
import type { CompletedSignature, SignatureStore } from "./sign-subscription";
import { SIGNATURE_CODE_MAX_ATTEMPTS } from "./signature-code";

/** Thrown inside the transaction to cancel all its writes. */
class SignatureConflictError extends Error {}

/** Signature store backed by the database. */
export const prismaSignatureStore: SignatureStore = {
  async findLatestChallenge(subscriptionId) {
    return prisma.signatureChallenge.findFirst({
      where: { subscriptionId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        codeHash: true,
        expiresAt: true,
        attempts: true,
        consumedAt: true,
        phone: true,
      },
    });
  },

  async recordFailedAttempt(challengeId) {
    // One update with a condition: never goes over the limit,
    // even if several wrong codes arrive at the same time.
    await prisma.signatureChallenge.updateMany({
      where: { id: challengeId, attempts: { lt: SIGNATURE_CODE_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
  },

  async completeSignature(signature: CompletedSignature) {
    const fromId = statusIdOf("DETAILS_COMPLETED");
    const toId = statusIdOf("SIGNED");

    try {
      await prisma.$transaction(async (tx) => {
        // The code is used only if it was not used yet (simple signature: no code).
        if (signature.challengeId !== null) {
          const used = await tx.signatureChallenge.updateMany({
            where: {
              id: signature.challengeId,
              subscriptionId: signature.subscriptionId,
              consumedAt: null,
            },
            data: { consumedAt: new Date() },
          });
          if (used.count !== 1) {
            // Throwing cancels the whole transaction: nothing is saved.
            throw new SignatureConflictError();
          }
        }
        // Only this user's subscription, and only if still DETAILS_COMPLETED.
        const moved = await tx.subscription.updateMany({
          where: {
            id: signature.subscriptionId,
            userId: signature.userId,
            statusId: fromId,
          },
          data: { statusId: toId },
        });
        if (moved.count !== 1) {
          throw new SignatureConflictError();
        }

        await tx.subscriptionStatusHistory.create({
          data: {
            subscriptionId: signature.subscriptionId,
            fromStatusId: fromId,
            toStatusId: toId,
            reason:
              signature.method === "SMS"
                ? "Signed with SMS code"
                : "Signed with one click",
          },
        });
        await tx.subscriptionSignature.create({
          data: {
            subscriptionId: signature.subscriptionId,
            method: signature.method,
            challengeId: signature.challengeId,
            signedByUserId: signature.userId,
            signerName: signature.signerName,
            ipAddress: signature.ipAddress,
            documentVersion: signature.documentVersion,
            generalTermsVersion: signature.generalTermsVersion,
            phone: signature.phone,
            consentsVersion: signature.consentsVersion,
            acceptedConsents: signature.acceptedConsents,
            contentHash: signature.contentHash,
          },
        });
      });
      return true;
    } catch (error) {
      if (error instanceof SignatureConflictError) {
        return false;
      }
      throw error;
    }
  },
};