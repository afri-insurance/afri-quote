/** Customer area: every page under this address needs a signed-in user. */
const DASHBOARD_PATH = "/dashboard";

const SIGN_IN_PATH = "/auth/signin";

/** True for /dashboard and everything below it, existing page or not. */
export function isDashboardPath(pathname: string): boolean {
  return pathname === DASHBOARD_PATH || pathname.startsWith(`${DASHBOARD_PATH}/`);
}

/** Sign-in page that brings the customer back to the page they asked for. */
export function signInPathFor(pathname: string, search: string): string {
  return `${SIGN_IN_PATH}?callbackUrl=${encodeURIComponent(`${pathname}${search}`)}`;
}
