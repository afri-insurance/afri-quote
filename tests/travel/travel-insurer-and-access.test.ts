import { AxiosError, type AxiosResponse } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  subscribePolicy: vi.fn(),
  getPolicy: vi.fn(),
  updatePolicy: vi.fn(),
  cancelPolicy: vi.fn(),
  session: vi.fn(),
  policy: vi.fn(),
  order: vi.fn(),
  quote: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ authOptions: {} }));
vi.mock("next-auth", () => ({ getServerSession: mocks.session }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "SESSION" }) }),
}));
vi.mock("@/lib/http/client", () => ({ evoCookieOptions: () => ({}) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    policy: { findFirst: mocks.policy },
    travelOrder: { findUnique: mocks.order },
  },
}));
vi.mock("@/lib/server/travel-quote-cache", () => ({
  peekTravelQuoteSession: mocks.quote,
  createQuoteSessionId: vi.fn(),
}));
vi.mock("@/services/travel.service", () => ({ travelService: mocks }));
// Open here, so that the ownership check behind the switch stays tested.
vi.mock("@/server/travel/policy-self-service", () => ({
  POLICY_SELF_SERVICE_ENABLED: true,
}));

import {
  cancelTravelPolicyAction,
  getTravelPolicyAction,
  updateTravelPolicyAction,
} from "@/actions/travel-session.actions";
import { buildContractEmail, buildTeamAlert } from "@/server/travel/travel-emails";
import { issueTravelContract } from "@/server/travel/travel-insurer";

const REQUEST = { quote_code: "Q-1" } as Parameters<typeof issueTravelContract>[0];

function httpError(status: number): Error {
  const cause = new AxiosError("refused", undefined, undefined, undefined, {
    status,
  } as AxiosResponse);
  return new Error("refused", { cause });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getPolicy.mockResolvedValue({ policy_number: "P-1" });
});

describe("contract request to the insurer", () => {
  it("sends the saved request unchanged and reads the contract number", async () => {
    mocks.subscribePolicy.mockResolvedValue({ policy_id: 777 });
    expect(await issueTravelContract(REQUEST)).toEqual({ kind: "ISSUED", policyId: "777" });
    expect(mocks.subscribePolicy).toHaveBeenCalledExactlyOnceWith(REQUEST);
  });

  it("tells a clear refusal from a missing answer", async () => {
    mocks.subscribePolicy.mockRejectedValue(httpError(422));
    expect(await issueTravelContract(REQUEST)).toEqual({ kind: "REFUSED" });
    for (const error of [httpError(500), httpError(408), new Error("timeout")]) {
      mocks.subscribePolicy.mockRejectedValue(error);
      expect(await issueTravelContract(REQUEST)).toEqual({ kind: "UNKNOWN" });
    }
    mocks.subscribePolicy.mockResolvedValue({});
    expect(await issueTravelContract(REQUEST)).toEqual({ kind: "UNKNOWN" });
  });
});

describe("access to a contract", () => {
  it("is refused to a stranger", async () => {
    expect((await getTravelPolicyAction("777")).error?.code).toBe("POLICY_NOT_FOUND");
    expect(mocks.getPolicy).not.toHaveBeenCalled();
  });

  it("is open to its signed-in owner", async () => {
    mocks.session.mockResolvedValue({ user: { id: "USER" } });
    mocks.policy.mockResolvedValue({ id: "1" });
    expect((await getTravelPolicyAction("777")).ok).toBe(true);
    expect(mocks.policy.mock.calls[0]![0].where).toEqual({
      externalPolicyId: "777",
      userId: "USER",
    });
  });

  it("is open to read, but not to change, for the browser that just bought it", async () => {
    mocks.order.mockResolvedValue({ quoteCode: "Q-1" });
    mocks.quote.mockResolvedValue({
      products: [{ name: "Standard", quote_code: "Q-1", prices: { price_net: 10 } }],
    });
    expect((await getTravelPolicyAction("777")).ok).toBe(true);

    const cancel = await cancelTravelPolicyAction({ policyId: "777", cancellation_reason: "x" });
    const update = await updateTravelPolicyAction({ policyId: "777", payload: { a: 1 } });
    expect([cancel.error?.code, update.error?.code]).toEqual([
      "POLICY_NOT_FOUND",
      "POLICY_NOT_FOUND",
    ]);
    expect(mocks.cancelPolicy).not.toHaveBeenCalled();
    expect(mocks.updatePolicy).not.toHaveBeenCalled();
  });

  it("is refused to a browser that bought another contract", async () => {
    mocks.order.mockResolvedValue({ quoteCode: "Q-1" });
    mocks.quote.mockResolvedValue({
      products: [{ name: "Standard", quote_code: "Q-2", prices: { price_net: 10 } }],
    });
    expect((await getTravelPolicyAction("777")).ok).toBe(false);
  });
});

describe("emails", () => {
  it("never puts a customer's text in the page code of the email", () => {
    const email = buildContractEmail({
      firstName: "<img src=x>",
      loginLink: "https://example.com/?a=1&b=2",
      hasAttachment: true,
    });
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("a=1&amp;b=2");
    expect(email.text).toContain("joint à cet email");
  });

  it("gives the team what it needs, without any passport number", () => {
    const alert = buildTeamAlert(
      {
        id: "123456",
        ptn: "PTN-1",
        amount: 8805,
        channel: "om",
        paymentPhone: "237690000000",
        planName: "Standard",
        destination: "Europe",
        externalPolicyId: null,
        createdAt: new Date("2026-12-22T10:00:00Z"),
        subscriptionRequest: {
          policy_holder: [
            { first_name: "Test", last_name: "Customer", email: "customer@example.com" },
          ],
          beneficiaries: [{ passport_number: "SECRET-PASSPORT" }],
        } as never,
      },
      "INSURER_REFUSED",
    );
    expect(alert.text).toContain("LE CLIENT A PAYÉ");
    expect(alert.text).toContain("PTN-1");
    expect(alert.text).not.toContain("SECRET-PASSPORT");
  });
});
