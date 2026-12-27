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
    productLabel: "Assurance Voyage",
    description:
      [policy.destination, policy.planCategory].filter(Boolean).join(" · ") || null,
    reference: externalPolicyId ?? policy.id,
    statusGroup: "ACTIVE",
    statusLabel: "Contrat émis",
    date: policy.createdAt,
    amount: policy.amount,
    // Every action needs the contract id of the insurer.
    actions:
      externalPolicyId && detailHref
        ? [
            detailAction(detailHref),
            { kind: "LINK", label: "Mettre à jour", href: `${detailHref}/update` },
            {
              kind: "CANCEL_TRAVEL_POLICY",
              label: "Annuler le contrat",
              externalPolicyId,
            },
          ]
        : [],
    detailHref,
  };
}
