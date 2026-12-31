import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import type { SelectionLine } from "@/server/subscription/pricing/describe-selection";

interface SubscriptionSummaryAsideProps {
  productName: string;
  lines: readonly SelectionLine[];
  /** Name of the amount: it depends on the product. */
  premiumLabel: string | undefined;
  premiumAmount: number;
}

/** Summary box shown beside every subscription step. */
export function SubscriptionSummaryAside({
  productName,
  lines,
  premiumLabel,
  premiumAmount,
}: SubscriptionSummaryAsideProps) {
  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
      <h2 className="bg-brand-primary px-5 py-4 text-lg font-bold text-white">
        Récapitulatif
      </h2>
      <dl className="divide-y divide-gray-100 px-5 text-sm">
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-gray-600">Produit</dt>
          <dd className="font-semibold text-brand-primary">{productName}</dd>
        </div>
        {lines.map((line) => (
          <div key={line.label} className="flex justify-between gap-4 py-3">
            <dt className="text-gray-600">{line.label}</dt>
            <dd className="text-right">{line.value}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-4 py-4">
          <dt className="font-semibold">{premiumLabel ?? "Montant à payer"}</dt>
          <dd className="text-lg font-bold">
            {formatAutoAmount(premiumAmount, "FCFA")}
          </dd>
        </div>
      </dl>
    </div>
  );
}