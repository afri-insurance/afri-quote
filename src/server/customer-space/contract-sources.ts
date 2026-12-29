import "server-only";

import { prisma } from "@/lib/prisma";
import { statusCodeOf } from "@/server/subscription/statuses";

import type { ContractSource } from "./customer-contract";
import { subscriptionsToContracts } from "./subscription-adapter";
import { travelPolicyToContract } from "./travel-adapter";

const loadSubscriptions: ContractSource = async (userId) => {
  const subscriptions = await prisma.subscription.findMany({
    where: { userId },
    select: {
      id: true,
      productId: true,
      quoteSelection: true,
      premiumAmount: true,
      statusId: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return subscriptionsToContracts(
    subscriptions.map(({ quoteSelection, statusId, ...subscription }) => ({
      ...subscription,
      selection: quoteSelection,
      status: statusCodeOf(statusId),
    })),
    new Date(),
  );
};

const loadTravelPolicies: ContractSource = async (userId) => {
  const policies = await prisma.policy.findMany({
    where: { userId },
    select: {
      id: true,
      externalPolicyId: true,
      planCategory: true,
      destination: true,
      createdAt: true,
    },
  });
  // The amount is only on the order that led to the policy.
  const externalIds = policies.flatMap((policy) => policy.externalPolicyId ?? []);
  const orders =
    externalIds.length > 0
      ? await prisma.travelOrder.findMany({
          where: { externalPolicyId: { in: externalIds } },
          select: { externalPolicyId: true, amount: true },
        })
      : [];
  const amounts = new Map(orders.map((order) => [order.externalPolicyId, order.amount]));

  return policies.map((policy) =>
    travelPolicyToContract({
      ...policy,
      amount: amounts.get(policy.externalPolicyId) ?? null,
    }),
  );
};

/**
 * One source per kind of data, not per product: a new subscription product
 * only needs its entry in the products registry.
 */
export const CONTRACT_SOURCES: readonly ContractSource[] = [
  loadSubscriptions,
  loadTravelPolicies,
];
