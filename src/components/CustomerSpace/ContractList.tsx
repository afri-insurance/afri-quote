import { FileText, ShieldCheck } from "lucide-react";
import Link from "next/link";

import Badge from "@/components/ui/badge/Badge";
import { Button } from "@/components/ui/button";
import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import { QUOTE_HUB_PATH } from "@/lib/constants/quote-product-routes";
import {
  groupByStatus,
  type CustomerContract,
  type StatusGroup,
} from "@/server/customer-space/customer-contract";

import { ContractActions } from "./ContractActions";

const GROUP_VIEWS: Record<
  StatusGroup,
  { title: string; badgeColor: "warning" | "success" | "light" }
> = {
  IN_PROGRESS: { title: "En cours", badgeColor: "warning" },
  ACTIVE: { title: "Actifs", badgeColor: "success" },
  CLOSED: { title: "Terminés", badgeColor: "light" },
};

/** Date in Cameroon, whatever the time zone of the server. */
const dateFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeZone: "Africa/Douala",
});

export function ContractList({ contracts }: { contracts: CustomerContract[] }) {
  if (contracts.length === 0) {
    return <EmptyState />;
  }
  return (
    <div className="space-y-8">
      {groupByStatus(contracts).map(({ group, contracts: items }) => (
        <section key={group} aria-labelledby={`contracts-${group}`} className="space-y-3">
          <h2
            id={`contracts-${group}`}
            className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100"
          >
            <FileText className="h-5 w-5 text-orange-500" aria-hidden />
            {GROUP_VIEWS[group].title} ({items.length})
          </h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-white dark:bg-slate-900">
            {items.map((contract) => (
              <ContractRow key={contract.key} contract={contract} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** One line on a large screen, a short block with its buttons on a phone. */
function ContractRow({ contract }: { contract: CustomerContract }) {
  const { productLabel, description, detailHref, amount, actions } = contract;
  return (
    <li className="flex items-center gap-3 px-4 py-3 md:gap-4">
      <div className="min-w-0 flex-1 space-y-1 text-sm md:flex md:items-center md:gap-4 md:space-y-0">
        <div className="md:w-44 md:shrink-0">
          <Badge size="sm" color={GROUP_VIEWS[contract.statusGroup].badgeColor}>
            {contract.statusLabel}
          </Badge>
        </div>
        <div className="min-w-0 md:flex-1">
          <h3 className="font-semibold text-slate-900 dark:text-slate-100">
            {detailHref ? (
              <Link href={detailHref} className="hover:underline">
                {productLabel}
              </Link>
            ) : (
              productLabel
            )}
          </h3>
          {description && (
            <p className="text-xs text-slate-600 dark:text-slate-300">{description}</p>
          )}
        </div>
        <div className="flex flex-wrap items-baseline gap-x-2 md:block md:shrink-0 md:text-right">
          {amount !== null && (
            <p className="whitespace-nowrap font-medium text-slate-800 dark:text-slate-200">
              {formatAutoAmount(amount)}
            </p>
          )}
          <p className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
            {dateFormat.format(contract.date)}
          </p>
        </div>
      </div>

      {/* Fixed width on large screens, so that the lines stay aligned. */}
      <div className="shrink-0 md:w-38">
        {actions.length > 0 && (
          <ContractActions
            actions={actions}
            contractName={[productLabel, description].filter(Boolean).join(" ")}
          />
        )}
      </div>
    </li>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center rounded-lg border border-border bg-white px-5 py-16 text-center dark:bg-slate-900">
      <ShieldCheck className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" aria-hidden />
      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
        Vous n&apos;avez pas encore de contrat
      </p>
      <Button
        asChild
        size="lg"
        className="mt-4 bg-brand-primary px-4 text-white hover:bg-brand-primary/90"
      >
        <Link href={QUOTE_HUB_PATH}>Découvrir nos produits</Link>
      </Button>
    </div>
  );
}
