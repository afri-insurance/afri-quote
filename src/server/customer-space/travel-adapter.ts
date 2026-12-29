import { detailAction, type CustomerContract } from "./customer-contract";

export interface TravelPolicyRecord {
  id: string;
  /** Contract id of the insurer. Missing on some old policies. */
  externalPolicyId: string | null;
  planCategory: string;
  destination: string;
  createdAt: Date;
  /** Amount paid, null for policies older than our travel orders. */
  amount: number | null;
}

/**
 * A policy is saved only once the insurer has issued it. We do not keep its
 * end date or its cancellation, so the label says no more than "issued".
 */
export function travelPolicyToContract(policy: TravelPolicyRecord): CustomerContract {
  const externalPolicyId = policy.externalPolicyId?.trim() || null;
  const detailHref = externalPolicyId
    ? `/dashboard/policies/${encodeURIComponent(externalPolicyId)}`
    : null;

  return {
    key: `travel-${policy.id}`,
    section: "CONTRACT",
    productLabel: "Assurance Voyage",
    description:
      [policy.destination, policy.planCategory].filter(Boolean).join(" · ") || null,
    reference: externalPolicyId ?? policy.id,
    statusLabel: "Contrat émis",
    date: policy.createdAt,
    expiresAt: null,
    amount: policy.amount,
    // Read only: changing or cancelling a policy is not offered online for now.
    // The documents are on the detail page.
    actions: detailHref ? [detailAction(detailHref)] : [],
    detailHref,
  };
}
