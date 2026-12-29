import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ getServerSession: mocks.session }));
vi.mock("@/auth", () => ({ authOptions: {} }));

import { GET } from "@/app/(website)/conditions-generales/[version]/route";
import { HEMLE } from "@/server/subscription/products/hemle";

/** Every version published so far: a customer may have accepted any of them. */
const PUBLISHED_VERSIONS = ["hemle-cg-provisoire-1", "hemle-cg-1"];

function open(version: string) {
  return GET(new Request(`http://localhost/conditions-generales/${version}`), {
    params: Promise.resolve({ version }),
  });
}

describe("general terms route", () => {
  beforeEach(() => mocks.session.mockResolvedValue({ user: { id: "user-1" } }));

  it.each([null, { user: {} }])("asks a visitor to sign in (%j)", async (session) => {
    mocks.session.mockResolvedValue(session);
    const response = await open(HEMLE.generalTermsVersion);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      `http://localhost/auth/signin?callbackUrl=%2Fconditions-generales%2F${HEMLE.generalTermsVersion}`,
    );
  });

  it("uses a published version for Hemlé", () => {
    expect(PUBLISHED_VERSIONS.at(-1)).toBe(HEMLE.generalTermsVersion);
  });

  it.each(PUBLISHED_VERSIONS)(
    "opens %s for a signed-in customer, and no shared cache keeps it",
    async (version) => {
      const response = await open(version);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/pdf");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      const pdf = Buffer.from(await response.arrayBuffer());
      expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    },
  );

  it.each(["unknown", "../../package", "..", "", "HEMLE", "hemle-cg-provisoire-1.pdf"])(
    "finds nothing for %j",
    async (version) => {
      expect((await open(version)).status).toBe(404);
    },
  );
});
