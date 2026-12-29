import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

import { authOptions } from "@/auth";
import { buildReceipt } from "@/server/subscription/receipt/build-receipt";
import { findOwnedPaidSubscription } from "@/server/subscription/receipt/prisma-receipt-store";
import { RECEIPT_FILENAME, renderReceipt } from "@/server/subscription/receipt/render-receipt";

/** Longest id accepted (size of the database column). */
const MAX_ID_LENGTH = 191;

/** Downloads the receipt of a paid subscription. Only its owner can have it. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ subscriptionId: string }> },
) {
  const { subscriptionId } = await params;
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    const paymentPage = `/souscription/${encodeURIComponent(subscriptionId)}/paiement`;
    return NextResponse.redirect(
      new URL(`/auth/signin?callbackUrl=${encodeURIComponent(paymentPage)}`, request.url),
    );
  }

  // Unknown, unpaid and someone else's subscription get the same answer.
  const subscription =
    subscriptionId.length <= MAX_ID_LENGTH
      ? await findOwnedPaidSubscription(subscriptionId, userId)
      : null;
  if (!subscription) {
    return new NextResponse("Reçu introuvable.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const pdf = await renderReceipt(buildReceipt(subscription));
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${RECEIPT_FILENAME}"`,
      // Personal data: never kept by a shared cache.
      "Cache-Control": "private, no-store",
    },
  });
}
