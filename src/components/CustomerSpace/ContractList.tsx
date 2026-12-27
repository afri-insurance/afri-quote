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
  dateStyle: "long",
  timeZone: "Africa/Douala",
});

export function ContractList({ contracts }: { contracts: CustomerContract[] }) {
  if (contracts.length === 0) {
    return <EmptyState />;
  }
  return (
    <div className="space-y-8">
      {groupByStatus(contracts).map(({ group, contracts: items }) => (
        <section key={group} aria-labelledby={`contracts-${group}`} className="space-y-4">
          <h2
            id={`contracts-${group}`}
            className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100"
          >
            <FileText className="h-5 w-5 text-orange-500" aria-hidden />
            {GROUP_VIEWS[group].title} ({items.length})
          </h2>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {items.map((contract) => (
              <ContractCard key={contract.key} contract={contract} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ContractCard({ contract }: { contract: CustomerContract }) {
  return (
    <li className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-white p-5 dark:bg-slate-900">
      <div className="space-y-2">
        <Badge size="sm" color={GROUP_VIEWS[contract.statusGroup].badgeColor}>
          {contract.statusLabel}
        </Badge>
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {contract.detailHref ? (
            <Link href={contract.detailHref} className="hover:underline">
              {contract.productLabel}
            </Link>
          ) : (
            contract.productLabel
          )}
        </h3>
        {contract.description && (
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {contract.description}
          </p>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <Detail label="Date">{dateFormat.format(contract.date)}</Detail>
        {contract.amount !== null && (
          <Detail label="Montant">{formatAutoAmount(contract.amount)}</Detail>
        )}
        <div className="col-span-2">
          <Detail label="Référence">
            <span className="break-all font-mono text-xs">{contract.reference}</span>
          </Detail>
        </div>
      </dl>

      {contract.actions.length > 0 && (
        <div className="mt-auto">
          <ContractActions actions={contract.actions} reference={contract.reference} />
        </div>
      )}
    </li>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="text-slate-800 dark:text-slate-200">{children}</dd>
    </div>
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
