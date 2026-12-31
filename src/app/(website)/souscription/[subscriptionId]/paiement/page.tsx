import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";

import { authOptions } from "@/auth";
import { QuotePageLayout } from "@/components/Quote/layout/QuotePageLayout";
import { ProgressBar } from "@/components/Quote/wizard/ProgressBar";
import { PaymentPanel } from "@/components/Subscription/PaymentPanel";
import { SubscriptionSummaryAside } from "@/components/Subscription/SubscriptionSummaryAside";
import { initialPaymentState } from "@/lib/subscription/payment-view";
import { SUBSCRIPTION_STEP_LABELS } from "@/lib/subscription/subscription-display";
import { loadOwnedSubscription } from "@/server/subscription/load-subscription-page";
import { describeSelection } from "@/server/subscription/pricing/describe-selection";
import { getProduct } from "@/server/subscription/products";

export const metadata: Metadata = {
  title: "Paiement | Afri Insurance",
  robots: { index: false, follow: false },
};

/** Position of "Paiement" in the progress bar (the first step is 0). */
const PAYMENT_STEP = 4;

export default async function SubscriptionPaymentPage({
  params,
}: {
  params: Promise<{ subscriptionId: string }>;
}) {
  const { subscriptionId } = await params;
  const detailsPage = `/souscription/${encodeURIComponent(subscriptionId)}`;

  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    redirect(`/auth/signin?callbackUrl=${encodeURIComponent(`${detailsPage}/paiement`)}`);
  }

  // Someone else's subscription is "not found", like an unknown one.
  const subscription = await loadOwnedSubscription(subscriptionId, userId);
  if (!subscription) {
    notFound();
  }

  // Not signed yet, or cancelled: the details page shows the right step.
  const initialState = initialPaymentState(subscription.status);
  if (!initialState) {
    redirect(detailsPage);
  }

  const product = getProduct(subscription.productId);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <QuotePageLayout
        progress={
          <ProgressBar
            currentStep={initialState === "PAID" ? PAYMENT_STEP + 1 : PAYMENT_STEP}
            totalSteps={SUBSCRIPTION_STEP_LABELS.length}
            stepLabels={SUBSCRIPTION_STEP_LABELS}
            showContractStep
          />
        }
        aside={
          <SubscriptionSummaryAside
            productName={product?.name ?? subscription.productId}
            lines={describeSelection(subscription.productId, subscription.selection) ?? []}
            premiumLabel={product?.premiumLabel}
            premiumAmount={subscription.premiumAmount}
          />
        }
      >
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-brand-secondary">Paiement</h1>
          <PaymentPanel
            subscriptionId={subscription.id}
            premiumAmount={subscription.premiumAmount}
            paymentNotice={product?.paymentNotice}
            initialState={initialState}
          />
        </div>
      </QuotePageLayout>
    </div>
  );
}
