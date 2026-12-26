import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { isDashboardPath, signInPathFor } from "@/lib/auth/dashboard-access";
import proxy, { config } from "@/proxy";

const BASE_URL = "http://localhost:3000";
const SECRET = "test-secret";

async function visit(path: string, sessionToken?: string) {
  const headers = sessionToken
    ? { cookie: `next-auth.session-token=${sessionToken}` }
    : undefined;
  const response = await proxy(new NextRequest(`${BASE_URL}${path}`, { headers }));
  return response.headers.get("location");
}

describe("dashboard access", () => {
  beforeEach(() => {
    vi.stubEnv("NEXTAUTH_URL", BASE_URL);
    vi.stubEnv("NEXTAUTH_SECRET", SECRET);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    "/dashboard",
    "/dashboard/user-management",
    "/dashboard/policies/42/update",
    "/dashboard/policies/a.b",
    "/dashboard/page-added-later",
  ])("sends a signed-out visitor to the sign-in page: %s", async (path) => {
    expect(await visit(path)).toBe(
      `${BASE_URL}/auth/signin?callbackUrl=${encodeURIComponent(path)}`,
    );
  });

  it("lets a signed-in customer in", async () => {
    const token = await encode({ token: { id: "user-1", isGuest: false }, secret: SECRET });
    expect(await visit("/dashboard", token)).toBeNull();
  });

  it("refuses a session signed with another secret", async () => {
    const token = await encode({ token: { id: "user-1", isGuest: false }, secret: "other" });
    expect(await visit("/dashboard", token)).toContain("/auth/signin");
  });

  it("refuses an expired session", async () => {
    const token = await encode({
      token: { id: "user-1", isGuest: false },
      secret: SECRET,
      maxAge: -3600,
    });
    expect(await visit("/dashboard", token)).toContain("/auth/signin");
  });

  it.each(["/", "/hemle", "/voyage", "/auth/signin", "/dashboards"])(
    "leaves public pages open: %s",
    async (path) => {
      expect(await visit(path)).toBeNull();
    },
  );

  it("still redirects the old quote addresses", async () => {
    expect(await visit("/subscribe")).toBe(`${BASE_URL}/voyage`);
  });

  it("covers the whole area, even addresses with a dot", () => {
    expect(config.matcher).toContain("/dashboard/:path*");
    expect(isDashboardPath("/dashboard/a.b")).toBe(true);
  });

  it("keeps the search part of the address", () => {
    expect(signInPathFor("/dashboard", "?a=1&b=2")).toBe(
      "/auth/signin?callbackUrl=%2Fdashboard%3Fa%3D1%26b%3D2",
    );
  });
});
