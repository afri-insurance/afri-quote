import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  advanceTravelOrder,
  EMAIL_ALERT_AFTER_MS,
  ISSUING_TIMEOUT_MS,
  notifyTravelOrder,
  type ProcessTravelOrderDependencies,
  type TravelOrderRecord,
} from "@/server/travel/process-travel-order";

const START = new Date("2026-12-22T10:00:00Z");
const REQUEST = { quote_code: "Q-1" } as TravelOrderRecord["subscriptionRequest"];

let order: TravelOrderRecord;
let now: Date;

const findTransactions = vi.fn<ProcessTravelOrderDependencies["findTransactions"]>();
const issueContract = vi.fn<ProcessTravelOrderDependencies["issueContract"]>();
const sendContractEmail = vi.fn<ProcessTravelOrderDependencies["sendContractEmail"]>();
const sendTeamAlert = vi.fn<ProcessTravelOrderDependencies["sendTeamAlert"]>();
const logError = vi.fn<(message: string) => void>();
const moveOrder = vi.fn<ProcessTravelOrderDependencies["store"]["moveOrder"]>();

/** Same rule as the database: a move only works from the expected status. */
async function moveInMemory(
  ...[, from, to, changes]: Parameters<ProcessTravelOrderDependencies["store"]["moveOrder"]>
): Promise<boolean> {
  if (order.status !== from) return false;
  order = { ...order, ...changes, status: to, updatedAt: now };
  return true;
}

const dependencies: ProcessTravelOrderDependencies = {
  store: {
    findOrder: async () => ({ ...order }),
    moveOrder,
    markEmailSent: async () => {
      order.emailSentAt = now;
    },
    markAlerted: async () => {
      order.alertedAt = now;
    },
  },
  findTransactions,
  issueContract,
  sendContractEmail,
  sendTeamAlert,
  now: () => now,
  logError,
};

const advance = () => advanceTravelOrder(dependencies, "123456");
const notify = () => notifyTravelOrder(dependencies, "123456");

beforeEach(() => {
  vi.resetAllMocks();
  now = START;
  order = {
    id: "123456",
    planName: "Standard",
    destination: "Europe",
    amount: 8805,
    channel: "om",
    paymentPhone: "237690000000",
    subscriptionRequest: REQUEST,
    status: "PAYMENT_PENDING",
    ptn: "PTN-1",
    reviewReason: null,
    externalPolicyId: null,
    emailSentAt: null,
    alertedAt: null,
    createdAt: START,
    updatedAt: START,
  };
  moveOrder.mockImplementation(moveInMemory);
  findTransactions.mockResolvedValue([{ ptn: "PTN-1", status: "SUCCESS" }]);
  issueContract.mockResolvedValue({ kind: "ISSUED", policyId: "777" });
});

describe("advanceTravelOrder", () => {
  it("asks for the contract once the payment is confirmed", async () => {
    expect(await advance()).toEqual({
      status: "CONTRACT_ISSUED",
      externalPolicyId: "777",
      errorCode: null,
    });
    expect(issueContract).toHaveBeenCalledExactlyOnceWith(REQUEST);
  });

  it("never asks for a contract without a payment", async () => {
    findTransactions.mockResolvedValue([{ ptn: "PTN-1", status: "PENDING" }]);
    expect((await advance())?.status).toBe("PAYMENT_PENDING");
    findTransactions.mockResolvedValue([{ ptn: "PTN-1", status: "PENDING", errorCode: 703108 }]);
    expect(await advance()).toMatchObject({ status: "PAYMENT_PENDING", errorCode: 703108 });
    findTransactions.mockRejectedValue(new Error("no answer"));
    expect((await advance())?.status).toBe("PAYMENT_PENDING");
    findTransactions.mockResolvedValue([{ ptn: "PTN-1", status: "ERRORED", errorCode: 703202 }]);
    expect(await advance()).toMatchObject({ status: "PAYMENT_FAILED", errorCode: 703202 });
    expect(issueContract).not.toHaveBeenCalled();
  });

  it("asks for only one contract when called several times at once", async () => {
    await Promise.all([advance(), advance(), advance(), advance()]);
    await advance();
    expect(issueContract).toHaveBeenCalledOnce();
    expect(order.status).toBe("CONTRACT_ISSUED");
  });

  it.each([
    ["REFUSED", "INSURER_REFUSED"],
    ["UNKNOWN", "INSURER_NO_ANSWER"],
  ] as const)("asks a person when the insurer answers %s, and never retries", async (kind, reason) => {
    issueContract.mockResolvedValue({ kind });
    expect((await advance())?.status).toBe("REVIEW");
    expect(order.reviewReason).toBe(reason);
    await advance();
    expect(issueContract).toHaveBeenCalledOnce();
  });

  it("tries again to save the contract number", async () => {
    let failures = 0;
    moveOrder.mockImplementation(async (...args) => {
      if (args[2] === "CONTRACT_ISSUED" && failures++ < 2) throw new Error("database down");
      return moveInMemory(...args);
    });
    expect((await advance())?.status).toBe("CONTRACT_ISSUED");
    expect(issueContract).toHaveBeenCalledOnce();
  });

  it("asks a person when the server stopped during the contract request", async () => {
    order.status = "ISSUING";
    now = new Date(START.getTime() + ISSUING_TIMEOUT_MS - 1);
    expect((await advance())?.status).toBe("ISSUING");
    now = new Date(START.getTime() + ISSUING_TIMEOUT_MS);
    expect((await advance())?.status).toBe("REVIEW");
    expect(issueContract).not.toHaveBeenCalled();
  });

  it("asks for the contract when a person marks the order as paid", async () => {
    order = { ...order, status: "PAID", reviewReason: "TOO_LONG", alertedAt: START };
    expect((await advance())?.status).toBe("CONTRACT_ISSUED");
    expect(findTransactions).not.toHaveBeenCalled();
  });
});

describe("notifyTravelOrder", () => {
  it("sends the contract once", async () => {
    order = { ...order, status: "CONTRACT_ISSUED", externalPolicyId: "777" };
    await notify();
    await notify();
    expect(sendContractEmail).toHaveBeenCalledOnce();
    expect(sendTeamAlert).not.toHaveBeenCalled();
  });

  it("tries again after a failed email, then warns the team once", async () => {
    order = { ...order, status: "CONTRACT_ISSUED", externalPolicyId: "777" };
    sendContractEmail.mockRejectedValue(new Error("mailbox down"));
    await notify();
    expect(sendTeamAlert).not.toHaveBeenCalled();

    now = new Date(START.getTime() + EMAIL_ALERT_AFTER_MS);
    await notify();
    await notify();
    expect(sendTeamAlert).toHaveBeenCalledOnce();
    expect(sendTeamAlert.mock.calls[0]![1]).toBe("EMAIL_NOT_SENT");

    sendContractEmail.mockResolvedValue();
    await notify();
    expect(order.emailSentAt).toEqual(now);
  });

  it("warns the team once about an order to check", async () => {
    order = { ...order, status: "REVIEW", reviewReason: "INSURER_REFUSED" };
    sendTeamAlert.mockRejectedValueOnce(new Error("mailbox down"));
    await notify();
    await notify();
    await notify();
    expect(sendTeamAlert).toHaveBeenCalledTimes(2);
    expect(sendTeamAlert.mock.calls[1]![1]).toBe("INSURER_REFUSED");
  });

  it("sends nothing while the payment is pending", async () => {
    await notify();
    expect(sendContractEmail).not.toHaveBeenCalled();
    expect(sendTeamAlert).not.toHaveBeenCalled();
  });
});
