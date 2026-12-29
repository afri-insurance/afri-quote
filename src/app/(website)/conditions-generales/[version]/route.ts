import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";

import { authOptions } from "@/auth";
import {
  GENERAL_TERMS_FILENAME,
  readGeneralTerms,
} from "@/server/subscription/general-terms/read-general-terms";

/** Opens a version of the general terms, for signed-in customers only. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ version: string }> },
) {
  const { version } = await params;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    const page = `/conditions-generales/${encodeURIComponent(version)}`;
    return NextResponse.redirect(
      new URL(`/auth/signin?callbackUrl=${encodeURIComponent(page)}`, request.url),
    );
  }

  const pdf = await readGeneralTerms(version);
  if (!pdf) {
    return new NextResponse("Conditions générales introuvables.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${GENERAL_TERMS_FILENAME}"`,
      // Never kept by a shared cache, which would serve it to visitors.
      "Cache-Control": "private, no-store",
    },
  });
}
