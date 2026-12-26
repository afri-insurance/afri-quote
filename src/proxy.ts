import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";

import { isDashboardPath, signInPathFor } from "@/lib/auth/dashboard-access";
import {
  LEGACY_PRODUCT_CODE_TO_PATH,
  QUOTE_PRODUCT_PATH,
} from "@/lib/constants/quote-product-routes";
import { URL_PARAM_PRODUCT } from "@/lib/constants/constant";

function redirectLegacyProductQuery(req: NextRequest): NextResponse | null {
  const path = req.nextUrl.pathname.replace(/\/$/, "") || "/";
  if (path !== "/") return null;

  const productCode = req.nextUrl.searchParams.get(URL_PARAM_PRODUCT)?.trim().toLowerCase();
  if (!productCode) return null;

  const targetPath = LEGACY_PRODUCT_CODE_TO_PATH[productCode];
  if (!targetPath) return null;

  const url = req.nextUrl.clone();
  url.pathname = targetPath;
  url.searchParams.delete(URL_PARAM_PRODUCT);
  return NextResponse.redirect(url);
}

/**
 * Sends signed-out visitors to the sign-in page, for the whole dashboard.
 * It only checks that someone is signed in: each page and action still
 * checks that the data belongs to this customer.
 */
async function redirectSignedOutVisitor(req: NextRequest): Promise<NextResponse | null> {
  const { pathname, search } = req.nextUrl;
  if (!isDashboardPath(pathname)) return null;

  const token = await getToken({ req });
  if (token?.id) return null;

  return NextResponse.redirect(new URL(signInPathFor(pathname, search), req.url));
}

export default async function proxy(req: NextRequest) {
  const signInRedirect = await redirectSignedOutVisitor(req);
  if (signInRedirect) return signInRedirect;

  const path = req.nextUrl.pathname.replace(/\/$/, "") || "/";

  if (path === "/subscribe") {
    const url = req.nextUrl.clone();
    url.pathname = QUOTE_PRODUCT_PATH.travel;
    url.searchParams.delete(URL_PARAM_PRODUCT);
    return NextResponse.redirect(url);
  }

  const legacyRedirect = redirectLegacyProductQuery(req);
  if (legacyRedirect) return legacyRedirect;

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Listed apart: the rule below skips addresses that contain a dot.
    "/dashboard/:path*",
    "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*|images).*)",
  ],
};
