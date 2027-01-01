import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";

import { authOptions } from "@/auth";
import { QuotePageLayout } from "@/components/Quote/layout/QuotePageLayout";
import { ProgressBar } from "@/components/Quote/wizard/ProgressBar";
import {
  BeneficiariesReview,
  PersonsReview,
} from "@/components/Subscription/ReviewSections";
import { ContractDocumentsSection } from "@/components/Subscription/ContractDocumentsSection";
import { SignatureConsentForm } from "@/components/Subscription/SignatureConsentForm";
import { SubscriptionSummaryAside } from "@/components/Subscription/SubscriptionSummaryAside";
import {
  SIGNATURE_CONSENTS,
  SIGNATURE_CONSENTS_VERSION,
} from "@/lib/subscription/signature-consents";
import { SUBSCRIPTION_STEP_LABELS } from "@/lib/subscription/subscription-display";
import { loadOwnedSubscription } from "@/server/subscription/load-subscription-page";
import { getProduct } from "@/server/subscription/products";
import { buildSubscriptionReview } from "@/server/subscription/review/build-review";
import { computeReviewHash } from "@/server/subscription/review/review-hash";

export const metadata: Metadata = {
  title: "Vérifiez et signez | Afri Insurance",
  robots: { index: false, follow: false },
};

/** Position of "Signature" in the progress bar (the first step is 0). */
const SIGNATURE_STEP = 3;

export default async function SubscriptionSignaturePage({
  params,
}: {
  params: Promise<{ subscriptionId: string }>;
}) {
  const { subscriptionId } = await params;
  const detailsPage = `/souscription/${encodeURIComponent(subscriptionId)}`;

  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    redirect(`/auth/signin?callbackUrl=${encodeURIComponent(`${detailsPage}/signature`)}`);
  }

  // Someone else's subscription is "not found", like an unknown one.
  const subscription = await loadOwnedSubscription(subscriptionId, userId);
  if (!subscription) {
    notFound();
  }

  const product = getProduct(subscription.productId);
  const result = buildSubscriptionReview(subscription, product);
  // Draft, already signed, paid...: the details page shows the right step.
  if (!result.ok && result.error === "NOT_READY") {
    redirect(detailsPage);
  }
  if (!result.ok || !product) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <p className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Votre dossier est incomplet. Merci de vérifier vos informations.{" "}
          <Link href={detailsPage} className="font-semibold underline">
            Revenir à mes informations
          </Link>
        </p>
      </div>
    );
  }

  const { review } = result;
  const generalTermsUrl = `/conditions-generales/${product.generalTermsVersion}`;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <QuotePageLayout
        progress={
          <ProgressBar
            currentStep={SIGNATURE_STEP}
            totalSteps={SUBSCRIPTION_STEP_LABELS.length}
            stepLabels={SUBSCRIPTION_STEP_LABELS}
            showReceiptStep
          />
        }
        aside={
          <SubscriptionSummaryAside
            productName={review.productName}
            lines={review.selection}
            premiumLabel={product.premiumLabel}
            premiumAmount={review.premiumAmount}
          />
        }
      >
        <div className="space-y-6">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold text-brand-secondary">Vérifiez et signez</h1>
            <p className="text-sm text-gray-600">
              Relisez attentivement vos informations. Une fois signée, votre demande ne
              pourra plus être modifiée.
            </p>
          </div>

          <PersonsReview
            persons={review.persons}
            beneficiaryRole={product.beneficiaryRole}
            school={product.beneficiaryRole && review.beneficiaries[0].fullName}
            editHref={detailsPage}
          />
          {!product.beneficiaryRole && (
            <BeneficiariesReview
              beneficiaries={review.beneficiaries}
              editHref={detailsPage}
            />
          )}

          <ContractDocumentsSection
            subscriptionId={review.subscriptionId}
            generalTermsUrl={generalTermsUrl}
          />

          <SignatureConsentForm
            subscriptionId={review.subscriptionId}
            consents={SIGNATURE_CONSENTS}
            phoneMasked={review.signaturePhoneMasked}
            reviewHash={computeReviewHash(review, SIGNATURE_CONSENTS_VERSION)}
            generalTermsUrl={generalTermsUrl}
          />
        </div>
      </QuotePageLayout>
    </div>
  );
}