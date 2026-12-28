import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

import { authOptions } from "@/auth";
import { loadOwnedSubscription } from "@/server/subscription/load-subscription-page";
import { getProduct } from "@/server/subscription/products";
import { buildContractProposal } from "@/server/subscription/proposal/build-contract-proposal";
import {
  CONTRACT_PROPOSAL_FILENAME,
  renderContractProposal,
} from "@/server/subscription/proposal/render-contract-proposal";

function textResponse(text: string, status: number) {
  return new NextResponse(text, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

/** Opens the contract proposal of a subscription ready to sign, for its owner only. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ subscriptionId: string }> },
) {
  const { subscriptionId } = await params;
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    const signaturePage = `/souscription/${encodeURIComponent(subscriptionId)}/signature`;
    return NextResponse.redirect(
      new URL(`/auth/signin?callbackUrl=${encodeURIComponent(signaturePage)}`, request.url),
    );
  }

  const subscription = await loadOwnedSubscription(subscriptionId, userId);
  const result = subscription
    ? buildContractProposal(subscription, getProduct(subscription.productId), new Date())
    : null;
  // Unknown, not ready and someone else's subscription get the same answer.
  if (result === null || (!result.ok && result.error === "NOT_READY")) {
    return textResponse("Projet de contrat introuvable.", 404);
  }
  if (!result.ok) {
    return textResponse(
      "Le projet de contrat ne peut pas être préparé. Merci de refaire votre devis ou de nous contacter.",
      409,
    );
  }

  const pdf = await renderContractProposal(result.proposal);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${CONTRACT_PROPOSAL_FILENAME}"`,
      // Personal data: never kept by a shared cache.
      "Cache-Control": "private, no-store",
    },
  });
}
