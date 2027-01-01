/**
 * Common shape of everything a customer has with us, whatever the product.
 * The customer space only knows this shape: each kind of data (subscriptions,
 * travel policies) has one adapter that produces it.
 * Pure functions: no database, no network call.
 */

/** CONTRACT: paid. TO_FINISH: a subscription the customer still has to finish. */
export type ContractSection = "CONTRACT" | "TO_FINISH";

/** A page or a file the customer can open from the line of the contract. */
export interface ContractAction {
  label: string;
  href: string;
  /** True for a file, false or missing for a page. */
  isDownload?: boolean;
}

export interface CustomerContract {
  /** Unique across all products (used as a list key). */
  key: string;
  section: ContractSection;
  productLabel: string;
  /** Helps to tell two contracts of the same product apart. */
  description: string | null;
  /** What the customer quotes to support. */
  reference: string;
  /** French label shown on the badge. */
  statusLabel: string;
  date: Date;
  /** When an unfinished subscription stops being shown, null if it does not. */
  expiresAt: Date | null;
  /** In FCFA, null when we do not know it. */
  amount: number | null;
  /** Buttons of the line, in order. */
  actions: ContractAction[];
  /** Choices of the drop-down menu beside the buttons. Missing: no menu. */
  menu?: ContractAction[];
  /** null when there is no page to show. */
  detailHref: string | null;
}

/** Gives the contracts of one customer, for one kind of data. */
export type ContractSource = (userId: string) => Promise<CustomerContract[]>;

export function detailAction(href: string): ContractAction {
  return { label: "Voir le détail", href };
}

/** Contracts of a customer from every source, most recent first. */
export async function loadCustomerContracts(
  userId: string,
  sources: readonly ContractSource[],
): Promise<CustomerContract[]> {
  const contracts = await Promise.all(sources.map((load) => load(userId)));
  return contracts.flat().sort((a, b) => b.date.getTime() - a.date.getTime());
}
