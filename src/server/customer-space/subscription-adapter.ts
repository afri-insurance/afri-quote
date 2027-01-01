import {
  expiryDateOf,
  pickInProgress,
  UNPAID_STATUSES,
} from "@/server/subscription/open-subscription";
import { describeSelection } from "@/server/subscription/pricing/describe-selection";
import { getProduct, getSubscribableProduct } from "@/server/subscription/products";
import { EDITABLE_STATUSES, type SubscriptionStatus } from "@/server/subscription/statuses";

import {
  detailAction,
  type ContractAction,
  type ContractSection,
  type CustomerContract,
} from "./customer-contract";

export interface SubscriptionRecord {
  id: string;
  productId: string;
  selection: unknown;
  premiumAmount: number;
  status: SubscriptionStatus;
  createdAt: Date;
  /** Last activity on the subscription. */
  updatedAt: Date;
}

interface StatusView {
  section: ContractSection;
  label: string;
  /** Buttons, from the address of the subscription page. */
  actions: (href: string) => ContractAction[];
}

const paidActions = (href: string): ContractAction[] => [
  detailAction(href),
  { label: "Télécharger le reçu", href: `${href}/recu`, isDownload: true },
];

/** A cancelled subscription is in neither section. */
const STATUS_VIEWS: Record<Exclude<SubscriptionStatus, "CANCELLED">, StatusView> = {
  DRAFT: {
    section: "TO_FINISH",
    label: "À finaliser",
    actions: (href) => [{ label: "Finaliser", href }],
  },
  DETAILS_COMPLETED: {
    section: "TO_FINISH",
    label: "À finaliser",
    actions: (href) => [{ label: "Finaliser", href: `${href}/signature` }],
  },
  SIGNED: {
    section: "TO_FINISH",
    label: "À payer",
    actions: (href) => [{ label: "Payer", href: `${href}/paiement` }],
  },
  // The payment page follows the payment and never starts a second one.
  PAYMENT_PENDING: {
    section: "TO_FINISH",
    label: "Paiement en attente",
    actions: (href) => [{ label: "Suivre mon paiement", href: `${href}/paiement` }],
  },
  // Paid, but the staff still has to issue the contract (see CONTRACT_NOTICE).
  PAID: {
    section: "CONTRACT",
    label: "Payé · contrat sous 48h",
    actions: paidActions,
  },
  CONTRACT_ISSUED: {
    section: "CONTRACT",
    label: "Contrat émis",
    actions: paidActions,
  },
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

/** Not signed yet: resume it, or change the choice first. */
function menuOf(
  record: SubscriptionRecord,
  href: string,
  resume: ContractAction,
): ContractAction[] | undefined {
  const canChange =
    EDITABLE_STATUSES.includes(record.status) &&
    getSubscribableProduct(record.productId) !== null;
  return canChange
    ? [
        { label: "Reprendre ma souscription", href: resume.href },
        { label: "Modifier mes choix", href: `${href}/modifier` },
      ]
    : undefined;
}

function toContract(record: SubscriptionRecord, view: StatusView): CustomerContract {
  const href = `/souscription/${encodeURIComponent(record.id)}`;
  const actions = view.actions(href);
  return {
    key: `subscription-${record.id}`,
    section: view.section,
    productLabel: getProduct(record.productId)?.name ?? record.productId,
    description: describe(record),
    reference: record.id,
    statusLabel: view.label,
    date: record.createdAt,
    expiresAt: expiryDateOf(record),
    amount: record.premiumAmount,
    actions,
    menu: menuOf(record, href, actions[0]),
    detailHref: view.section === "CONTRACT" ? href : null,
  };
}

/**
 * What to show of all the subscriptions of ONE customer: every paid one, and at
 * most one in progress per product. Expired ones are only left out here:
 * nothing is deleted.
 * Serves every product of the subscription registry, present and future.
 */
export function subscriptionsToContracts(
  records: readonly SubscriptionRecord[],
  now: Date,
): CustomerContract[] {
  const productIds = [...new Set(records.map((record) => record.productId))];
  const inProgress = new Set(
    productIds.map((productId) =>
      pickInProgress(
        records.filter((record) => record.productId === productId),
        now,
      ),
    ),
  );

  return records.flatMap((record) => {
    if (record.status === "CANCELLED") {
      return [];
    }
    if (UNPAID_STATUSES.includes(record.status) && !inProgress.has(record)) {
      return [];
    }
    return [toContract(record, STATUS_VIEWS[record.status])];
  });
}
