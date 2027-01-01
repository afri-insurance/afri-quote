import { Clock, FileText, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { ContractMenu } from "@/components/CustomerSpace/ContractMenu";
import Badge from "@/components/ui/badge/Badge";
import { Button } from "@/components/ui/button";
import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import { QUOTE_HUB_PATH } from "@/lib/constants/quote-product-routes";
import type {
  ContractAction,
  CustomerContract,
} from "@/server/customer-space/customer-contract";

/** Date in Cameroon, whatever the time zone of the server. */
const dateFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeZone: "Africa/Douala",
});

export function ContractList({ contracts }: { contracts: CustomerContract[] }) {
  const paid = contracts.filter((contract) => contract.section === "CONTRACT");
  const toFinish = contracts.filter((contract) => contract.section === "TO_FINISH");

  return (
    <div className="space-y-10">
      <section aria-labelledby="my-contracts" className="space-y-3">
        <h2
          id="my-contracts"
          className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100"
        >
          <FileText className="h-5 w-5 text-orange-500" aria-hidden />
          Mes contrats{paid.length > 0 && ` (${paid.length})`}
        </h2>
        {paid.length > 0 ? (
          <ul className="divide-y divide-border rounded-lg border border-border bg-white dark:bg-slate-900">
            {paid.map((contract) => (
              <ContractRow key={contract.key} contract={contract} />
            ))}
          </ul>
        ) : (
          <EmptyState />
        )}
      </section>

      {toFinish.length > 0 && (
        <section aria-labelledby="to-finish" className="space-y-3">
          <h2
            id="to-finish"
            className="flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300"
          >
            <Clock className="h-4 w-4" aria-hidden />À terminer
          </h2>
          <ul className="divide-y divide-border rounded-lg border border-dashed border-border">
            {toFinish.map((contract) => (
              <ContractRow key={contract.key} contract={contract} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** One line on a large screen, a short block with its buttons on a phone. */
function ContractRow({ contract }: { contract: CustomerContract }) {
  const { productLabel, description, detailHref, amount, actions, expiresAt } = contract;
  const contractName = [productLabel, description].filter(Boolean).join(" ");
  return (
    <li className="flex flex-col gap-3 px-4 py-3 text-sm xl:flex-row xl:items-center xl:gap-4">
      <div className="xl:w-44 xl:shrink-0">
        <Badge size="sm" color={contract.section === "CONTRACT" ? "success" : "light"}>
          {contract.statusLabel}
        </Badge>
      </div>
      <div className="min-w-0 xl:flex-1">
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
      <div className="flex flex-wrap items-baseline gap-x-2 xl:block xl:shrink-0 xl:text-right">
        {amount !== null && (
          <p className="whitespace-nowrap font-medium text-slate-800 dark:text-slate-200">
            {formatAutoAmount(amount)}
          </p>
        )}
        <p className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
          {expiresAt
            ? `Expire le ${dateFormat.format(expiresAt)}`
            : dateFormat.format(contract.date)}
        </p>
      </div>
      {/* Fixed width on large screens, so that the lines stay aligned. */}
      <div className="flex flex-wrap gap-2 xl:w-72 xl:shrink-0 xl:justify-end">
        {actions.map((action) => (
          <ActionButton key={action.label} action={action} contractName={contractName} />
        ))}
        {contract.menu && <ContractMenu items={contract.menu} contractName={contractName} />}
      </div>
    </li>
  );
}

function ActionButton({
  action,
  contractName,
}: {
  action: ContractAction;
  contractName: string;
}) {
  // Screen readers need to know which contract each button is about.
  const label = `${action.label} : ${contractName}`;
  return (
    <Button asChild variant="outline">
      {action.isDownload ? (
        // A plain link: a file must not be loaded in advance like a page.
        <a href={action.href} aria-label={label}>
          {action.label}
        </a>
      ) : (
        <Link href={action.href} aria-label={label}>
          {action.label}
        </Link>
      )}
    </Button>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center rounded-lg border border-border bg-white px-5 py-10 text-center dark:bg-slate-900">
      <ShieldCheck className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" aria-hidden />
      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
        Vous n&apos;avez pas encore de contrat actif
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
