import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";

import { authOptions } from "@/auth";
import { QuotePageLayout } from "@/components/Quote/layout/QuotePageLayout";
import { ProgressBar } from "@/components/Quote/wizard/ProgressBar";
import { ChangeChoiceForm } from "@/components/Subscription/ChangeChoiceForm";
import { SubscriptionSummaryAside } from "@/components/Subscription/SubscriptionSummaryAside";
import { SUBSCRIPTION_STEP_LABELS } from "@/lib/subscription/subscription-display";
import { loadOwnedSubscription } from "@/server/subscription/load-subscription-page";
import { priceSelection } from "@/server/subscription/pricing";
import { describeSelection } from "@/server/subscription/pricing/describe-selection";
import { getSubscribableProduct } from "@/server/subscription/products";
import { EDITABLE_STATUSES } from "@/server/subscription/statuses";

export const metadata: Metadata = {
  title: "Modifier mes choix | Afri Insurance",
  robots: { index: false, follow: false },
};

export default async function ChangeChoicePage({
  params,
}: {
  params: Promise<{ subscriptionId: string }>;
}) {
  const { subscriptionId } = await params;
  const detailsPage = `/souscription/${encodeURIComponent(subscriptionId)}`;

  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    redirect(`/auth/signin?callbackUrl=${encodeURIComponent(`${detailsPage}/modifier`)}`);
  }

  // Someone else's subscription is "not found", like an unknown one.
  const subscription = await loadOwnedSubscription(subscriptionId, userId);
  if (!subscription) {
    notFound();
  }

  // Signed, paid...: the details page says what to do next.
  const product = getSubscribableProduct(subscription.productId);
  if (!product || !EDITABLE_STATUSES.includes(subscription.status)) {
    redirect(detailsPage);
  }

  const { productId, selection } = subscription;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <QuotePageLayout
        progress={
          <ProgressBar
            currentStep={0}
            totalSteps={SUBSCRIPTION_STEP_LABELS.length}
            stepLabels={SUBSCRIPTION_STEP_LABELS}
            showReceiptStep
          />
        }
        aside={
          <SubscriptionSummaryAside
            productName={product.name}
            lines={describeSelection(productId, selection) ?? []}
            premiumLabel={product.premiumLabel}
            premiumAmount={subscription.premiumAmount}
          />
        }
      >
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-brand-secondary">Modifier mes choix</h1>
          <p className="text-sm text-gray-600">
            Le récapitulatif montre votre choix actuel. Après l&apos;enregistrement, vous
            vérifierez vos informations : les personnes à renseigner peuvent changer.
          </p>
          <ChangeChoiceForm
            subscriptionId={subscription.id}
            productId={productId}
            selection={priceSelection(productId, selection)?.selection ?? null}
          />
          <Link
            href="/dashboard"
            className="inline-block text-sm font-semibold text-brand-primary underline"
          >
            Revenir à mon espace client sans rien changer
          </Link>
        </div>
      </QuotePageLayout>
    </div>
  );
}
