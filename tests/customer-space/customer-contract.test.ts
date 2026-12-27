import { describe, expect, it } from "vitest";

import {
  groupByStatus,
  loadCustomerContracts,
  type CustomerContract,
} from "@/server/customer-space/customer-contract";
import {
  subscriptionToContract,
  type SubscriptionRecord,
} from "@/server/customer-space/subscription-adapter";
import {
  travelPolicyToContract,
  type TravelPolicyRecord,
} from "@/server/customer-space/travel-adapter";
import {
  SUBSCRIPTION_STATUSES,
  type SubscriptionStatus,
} from "@/server/subscription/statuses";

function subscription(changes: Partial<SubscriptionRecord> = {}): SubscriptionRecord {
  return {
    id: "sub1",
    productId: "hemle",
    selection: null,
    premiumAmount: 7000,
    status: "DRAFT",
    createdAt: new Date("2026-12-01T10:00:00Z"),
    ...changes,
  };
}

function policy(changes: Partial<TravelPolicyRecord> = {}): TravelPolicyRecord {
  return {
    id: "pol1",
    externalPolicyId: "EXT-1",
    planCategory: "Confort",
    destination: "France",
    createdAt: new Date("2026-12-02T10:00:00Z"),
    amount: 25000,
    ...changes,
  };
}

function actionLabels(contract: CustomerContract): string[] {
  return contract.actions.map((action) => action.label);
}

describe("subscriptionToContract", () => {
  it("reads the product name from the registry", () => {
    expect(subscriptionToContract(subscription())).toMatchObject({
      productLabel: "Afri Hemlé",
      reference: "sub1",
      amount: 7000,
      detailHref: "/souscription/sub1",
    });
  });

  it("still shows a subscription whose product or selection is unknown", () => {
    const contract = subscriptionToContract(subscription({ productId: "other" }));
    expect(contract.productLabel).toBe("other");
    expect(contract.description).toBeNull();
  });

  it.each<[SubscriptionStatus, string, string]>([
    ["DRAFT", "IN_PROGRESS", "À finaliser"],
    ["DETAILS_COMPLETED", "IN_PROGRESS", "À finaliser"],
    ["SIGNED", "IN_PROGRESS", "À payer"],
    ["PAYMENT_PENDING", "IN_PROGRESS", "Paiement en attente"],
    ["PAID", "IN_PROGRESS", "Payé, contrat en cours de création (sous 48h)"],
    ["CONTRACT_ISSUED", "ACTIVE", "Contrat émis"],
    ["CANCELLED", "CLOSED", "Annulé"],
  ])("shows %s in %s as \"%s\"", (status, statusGroup, statusLabel) => {
    expect(subscriptionToContract(subscription({ status }))).toMatchObject({
      statusGroup,
      statusLabel,
    });
  });

  it.each<[SubscriptionStatus, string]>([
    ["DRAFT", "/souscription/sub1"],
    ["DETAILS_COMPLETED", "/souscription/sub1/signature"],
    ["SIGNED", "/souscription/sub1/paiement"],
    ["PAYMENT_PENDING", "/souscription/sub1/paiement"],
  ])("resumes %s at %s", (status, href) => {
    expect(subscriptionToContract(subscription({ status })).actions[0]).toEqual({
      kind: "LINK",
      label: "Reprendre",
      href,
    });
  });

  it.each<SubscriptionStatus>(["PAID", "CONTRACT_ISSUED", "CANCELLED"])(
    "cannot resume %s, only see it",
    (status) => {
      expect(actionLabels(subscriptionToContract(subscription({ status })))).toEqual([
        "Voir le détail",
      ]);
    },
  );

  it("never offers the same page twice", () => {
    for (const status of SUBSCRIPTION_STATUSES) {
      const { actions } = subscriptionToContract(subscription({ status }));
      const hrefs = actions.map((action) => (action.kind === "LINK" ? action.href : ""));
      expect(new Set(hrefs).size).toBe(hrefs.length);
    }
  });
});

describe("travelPolicyToContract", () => {
  it("shows an issued contract with every action it had before", () => {
    const contract = travelPolicyToContract(policy());
    expect(contract).toMatchObject({
      productLabel: "Assurance Voyage",
      description: "France · Confort",
      reference: "EXT-1",
      statusGroup: "ACTIVE",
      statusLabel: "Contrat émis",
      amount: 25000,
      detailHref: "/dashboard/policies/EXT-1",
    });
    expect(contract.actions).toEqual([
      { kind: "LINK", label: "Voir le détail", href: "/dashboard/policies/EXT-1" },
      { kind: "LINK", label: "Mettre à jour", href: "/dashboard/policies/EXT-1/update" },
      {
        kind: "CANCEL_TRAVEL_POLICY",
        label: "Annuler le contrat",
        externalPolicyId: "EXT-1",
      },
    ]);
  });

  it.each([null, "", "  "])(
    "keeps a policy without insurer id (%j), but offers no action",
    (externalPolicyId) => {
      expect(travelPolicyToContract(policy({ externalPolicyId }))).toMatchObject({
        reference: "pol1",
        actions: [],
        detailHref: null,
      });
    },
  );
});

describe("loadCustomerContracts", () => {
  it("merges every source for this customer, most recent first", async () => {
    const askedFor: string[] = [];
    const contracts = await loadCustomerContracts("user1", [
      async (userId) => {
        askedFor.push(userId);
        return [subscriptionToContract(subscription())];
      },
      async (userId) => {
        askedFor.push(userId);
        return [travelPolicyToContract(policy())];
      },
    ]);
    expect(askedFor).toEqual(["user1", "user1"]);
    expect(contracts.map((contract) => contract.key)).toEqual([
      "travel-pol1",
      "subscription-sub1",
    ]);
  });
});

describe("groupByStatus", () => {
  it("orders the sections and leaves out the empty ones", () => {
    const sections = groupByStatus([
      subscriptionToContract(subscription({ status: "CANCELLED" })),
      subscriptionToContract(subscription({ id: "sub2" })),
    ]);
    expect(sections.map((section) => section.group)).toEqual(["IN_PROGRESS", "CLOSED"]);
    expect(sections[0].contracts[0].reference).toBe("sub2");
  });

  it("returns nothing for a customer without contract", () => {
    expect(groupByStatus([])).toEqual([]);
  });
});
