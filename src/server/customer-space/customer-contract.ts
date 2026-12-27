/**
 * Common shape of everything a customer has with us, whatever the product.
 * The customer space only knows this shape: each kind of data (subscriptions,
 * travel policies) has one adapter that produces it.
 * Pure functions: no database, no network call.
 */

/** Order of the sections on the page. */
export const STATUS_GROUPS = ["IN_PROGRESS", "ACTIVE", "CLOSED"] as const;
export type StatusGroup = (typeof STATUS_GROUPS)[number];

export type ContractAction =
  | { kind: "LINK"; label: string; href: string }
  /** Asks for a reason, then sends the request to the travel insurer. */
  | { kind: "CANCEL_TRAVEL_POLICY"; label: string; externalPolicyId: string };

export interface CustomerContract {
  /** Unique across all products (used as a list key). */
  key: string;
  productLabel: string;
  /** Helps to tell two contracts of the same product apart. */
  description: string | null;
  /** What the customer quotes to support. */
  reference: string;
  statusGroup: StatusGroup;
  /** French label shown on the badge. */
  statusLabel: string;
  date: Date;
  /** In FCFA, null when we do not know it. */
  amount: number | null;
  /** The first one is the main button of the line, the others go in its menu. */
  actions: ContractAction[];
  /** null when there is no page to show. */
  detailHref: string | null;
}

/** Gives the contracts of one customer, for one kind of data. */
export type ContractSource = (userId: string) => Promise<CustomerContract[]>;

export function detailAction(href: string): ContractAction {
  return { kind: "LINK", label: "Voir le détail", href };
}

/** Contracts of a customer from every source, most recent first. */
export async function loadCustomerContracts(
  userId: string,
  sources: readonly ContractSource[],
): Promise<CustomerContract[]> {
  const contracts = await Promise.all(sources.map((load) => load(userId)));
  return contracts.flat().sort((a, b) => b.date.getTime() - a.date.getTime());
}

/** Sections to show, in order. Empty ones are left out. */
export function groupByStatus(
  contracts: readonly CustomerContract[],
): { group: StatusGroup; contracts: CustomerContract[] }[] {
  return STATUS_GROUPS.map((group) => ({
    group,
    contracts: contracts.filter((contract) => contract.statusGroup === group),
  })).filter((section) => section.contracts.length > 0);
}
