import { describeSelection } from "@/server/subscription/pricing/describe-selection";
import { getProduct } from "@/server/subscription/products";
import type { SubscriptionStatus } from "@/server/subscription/statuses";

import {
  detailAction,
  type ContractAction,
  type CustomerContract,
  type StatusGroup,
} from "./customer-contract";

export interface SubscriptionRecord {
  id: string;
  productId: string;
  selection: unknown;
  premiumAmount: number;
  status: SubscriptionStatus;
  createdAt: Date;
}

interface StatusView {
  group: StatusGroup;
  label: string;
  /** Page where the customer continues, below the subscription page. */
  resumePath?: string;
}

const STATUS_VIEWS: Record<SubscriptionStatus, StatusView> = {
  DRAFT: { group: "IN_PROGRESS", label: "À finaliser", resumePath: "" },
  DETAILS_COMPLETED: {
    group: "IN_PROGRESS",
    label: "À finaliser",
    resumePath: "/signature",
  },
  SIGNED: { group: "IN_PROGRESS", label: "À payer", resumePath: "/paiement" },
  PAYMENT_PENDING: {
    group: "IN_PROGRESS",
    label: "Paiement en attente",
    resumePath: "/paiement",
  },
  // Paid, but the staff still has to issue the contract (see CONTRACT_NOTICE).
  PAID: {
    group: "IN_PROGRESS",
    label: "Payé, contrat en cours de création (sous 48h)",
  },
  CONTRACT_ISSUED: { group: "ACTIVE", label: "Contrat émis" },
  CANCELLED: { group: "CLOSED", label: "Annulé" },
};

/** Lines of the summary used to describe the contract (formula and option). */
const DESCRIPTION_LINES = 2;

function describe(record: SubscriptionRecord): string | null {
  const lines = describeSelection(record.productId, record.selection);
  return (
    lines
      ?.slice(0, DESCRIPTION_LINES)
      .map((line) => line.value)
      .join(" · ") ?? null
  );
}

/** Serves every product of the subscription registry, present and future. */
export function subscriptionToContract(record: SubscriptionRecord): CustomerContract {
  const view = STATUS_VIEWS[record.status];
  const detailHref = `/souscription/${encodeURIComponent(record.id)}`;

  const actions: ContractAction[] = [];
  if (view.resumePath !== undefined) {
    actions.push({
      kind: "LINK",
      label: "Reprendre",
      href: `${detailHref}${view.resumePath}`,
    });
  }
  // A draft is resumed on its detail page: one button is enough.
  if (view.resumePath !== "") {
    actions.push(detailAction(detailHref));
  }

  return {
    key: `subscription-${record.id}`,
    productLabel: getProduct(record.productId)?.name ?? record.productId,
    description: describe(record),
    reference: record.id,
    statusGroup: view.group,
    statusLabel: view.label,
    date: record.createdAt,
    amount: record.premiumAmount,
    actions,
    detailHref,
  };
}
