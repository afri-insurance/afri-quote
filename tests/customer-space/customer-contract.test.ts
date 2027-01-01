import { describe, expect, it } from "vitest";

import {
  loadCustomerContracts,
  type CustomerContract,
} from "@/server/customer-space/customer-contract";
import {
  subscriptionsToContracts,
  type SubscriptionRecord,
} from "@/server/customer-space/subscription-adapter";
import {
  travelPolicyToContract,
  type TravelPolicyRecord,
} from "@/server/customer-space/travel-adapter";
import type { SubscriptionStatus } from "@/server/subscription/statuses";

import { daysAgo, NOW } from "../subscription/fake-creation-store";

function subscription(changes: Partial<SubscriptionRecord> = {}): SubscriptionRecord {
  return {
    id: "sub1",
    productId: "hemle",
    selection: null,
    premiumAmount: 7000,
    status: "DRAFT",
    createdAt: new Date("2026-12-01T10:00:00Z"),
    updatedAt: daysAgo(1),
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

/** The only line shown for one subscription. */
function show(changes: Partial<SubscriptionRecord> = {}): CustomerContract {
  const contracts = subscriptionsToContracts([subscription(changes)], NOW);
  expect(contracts).toHaveLength(1);
  return contracts[0];
}

describe("subscriptionsToContracts", () => {
  it("reads the product name from the registry", () => {
    expect(show()).toMatchObject({
      productLabel: "Afri Hemlé",
      reference: "sub1",
      amount: 7000,
    });
  });

  it("still shows a subscription whose product or selection is unknown", () => {
    const contract = show({ productId: "other" });
    expect(contract.productLabel).toBe("other");
    expect(contract.description).toBeNull();
  });

  it.each<[SubscriptionStatus, string, string, string]>([
    ["DRAFT", "À finaliser", "Finaliser", "/souscription/sub1"],
    ["DETAILS_COMPLETED", "À finaliser", "Finaliser", "/souscription/sub1/signature"],
    ["SIGNED", "À payer", "Payer", "/souscription/sub1/paiement"],
    [
      "PAYMENT_PENDING",
      "Paiement en attente",
      "Suivre mon paiement",
      "/souscription/sub1/paiement",
    ],
  ])("shows %s to finish, with one button only", (status, statusLabel, label, href) => {
    expect(show({ status })).toMatchObject({
      section: "TO_FINISH",
      statusLabel,
      actions: [{ label, href }],
      detailHref: null,
    });
  });

  it.each<[SubscriptionStatus, string]>([
    ["DRAFT", "/souscription/sub1"],
    ["DETAILS_COMPLETED", "/souscription/sub1/signature"],
  ])("offers to resume or to change %s, in a menu", (status, resumeHref) => {
    expect(show({ status }).menu).toEqual([
      { label: "Reprendre ma souscription", href: resumeHref },
      { label: "Modifier mes choix", href: "/souscription/sub1/modifier" },
    ]);
  });

  it.each<SubscriptionStatus>(["SIGNED", "PAYMENT_PENDING", "PAID", "CONTRACT_ISSUED"])(
    "has no menu once signed (%s)",
    (status) => {
      expect(show({ status }).menu).toBeUndefined();
    },
  );

  it("has no menu for a product that cannot be subscribed online", () => {
    expect(show({ productId: "other" }).menu).toBeUndefined();
  });

  it.each<[SubscriptionStatus, string]>([
    ["PAID", "Payé · contrat sous 48h"],
    ["CONTRACT_ISSUED", "Contrat émis"],
  ])("shows %s as a contract, with its detail and its receipt", (status, statusLabel) => {
    // Even a long time after the last activity.
    expect(show({ status, updatedAt: daysAgo(400) })).toMatchObject({
      section: "CONTRACT",
      statusLabel,
      expiresAt: null,
      detailHref: "/souscription/sub1",
      actions: [
        { label: "Voir le détail", href: "/souscription/sub1" },
        {
          label: "Télécharger le reçu",
          href: "/souscription/sub1/recu",
          isDownload: true,
        },
      ],
    });
  });

  it("tells when a subscription to finish expires", () => {
    expect(show({ updatedAt: new Date("2026-12-20T08:00:00Z") }).expiresAt).toEqual(
      new Date("2027-01-03T08:00:00Z"),
    );
  });

  it("hides cancelled and expired subscriptions", () => {
    const records = [
      subscription({ status: "CANCELLED" }),
      subscription({ status: "DRAFT", updatedAt: daysAgo(15) }),
      subscription({ status: "SIGNED", updatedAt: daysAgo(15) }),
    ];
    expect(subscriptionsToContracts(records, NOW)).toEqual([]);
  });

  it("shows at most one to finish per product, and every contract", () => {
    const records = [
      subscription({ id: "older", updatedAt: daysAgo(3) }),
      subscription({ id: "latest", updatedAt: daysAgo(1) }),
      subscription({ id: "otherProduct", productId: "other", updatedAt: daysAgo(5) }),
      subscription({ id: "paid1", status: "PAID" }),
      subscription({ id: "paid2", status: "CONTRACT_ISSUED" }),
    ];
    expect(
      subscriptionsToContracts(records, NOW).map((contract) => contract.reference),
    ).toEqual(["latest", "otherProduct", "paid1", "paid2"]);
  });
});

describe("travelPolicyToContract", () => {
  it("shows an issued contract that can be read, but not changed or cancelled", () => {
    const contract = travelPolicyToContract(policy());
    expect(contract).toMatchObject({
      productLabel: "Assurance Voyage",
      description: "France · Confort",
      reference: "EXT-1",
      section: "CONTRACT",
      statusLabel: "Contrat émis",
      amount: 25000,
      detailHref: "/dashboard/policies/EXT-1",
    });
    expect(contract.actions).toEqual([
      { label: "Voir le détail", href: "/dashboard/policies/EXT-1" },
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
        return subscriptionsToContracts([subscription()], NOW);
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
