import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updatePolicy: vi.fn(),
  cancelPolicy: vi.fn(),
  policy: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ authOptions: {} }));
vi.mock("next-auth", () => ({
  getServerSession: async () => ({ user: { id: "USER" } }),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/http/client", () => ({ evoCookieOptions: () => ({}) }));
vi.mock("@/lib/prisma", () => ({ prisma: { policy: { findFirst: mocks.policy } } }));
vi.mock("@/lib/server/travel-quote-cache", () => ({}));
vi.mock("@/services/travel.service", () => ({ travelService: mocks }));

import {
  cancelTravelPolicyAction,
  updateTravelPolicyAction,
} from "@/actions/travel-session.actions";
import UpdatePolicyLayout from "@/app/(admin)/dashboard/policies/[policyId]/update/layout";

// Uses the real switch on purpose: these tests fail if it is turned on by mistake.
describe("online changes to a travel policy are closed", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.policy.mockResolvedValue({ id: "1" });
  });

  it("refuses to cancel, even for the owner, without calling the insurer", async () => {
    const result = await cancelTravelPolicyAction({
      policyId: "777",
      cancellation_reason: "Changement de projet",
    });
    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe("POLICY_SELF_SERVICE_CLOSED");
    expect(mocks.cancelPolicy).not.toHaveBeenCalled();
  });

  it("refuses to update, even for the owner, without calling the insurer", async () => {
    const result = await updateTravelPolicyAction({
      policyId: "777",
      payload: { start_date: "2027-01-01" },
    });
    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe("POLICY_SELF_SERVICE_CLOSED");
    expect(mocks.updatePolicy).not.toHaveBeenCalled();
  });

  it("sends the update page to the detail page", async () => {
    await UpdatePolicyLayout({
      children: null,
      params: Promise.resolve({ policyId: "777" }),
    });
    expect(mocks.redirect).toHaveBeenCalledExactlyOnceWith("/dashboard/policies/777");
  });
});
