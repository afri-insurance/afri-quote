import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";

import { authOptions } from "@/auth";
import { QuotePageLayout } from "@/components/Quote/layout/QuotePageLayout";
import { ProgressBar } from "@/components/Quote/wizard/ProgressBar";
import { ContractDocumentsSection } from "@/components/Subscription/ContractDocumentsSection";
import { SignatureConsentForm } from "@/components/Subscription/SignatureConsentForm";
import { SubscriptionSummaryAside } from "@/components/Subscription/SubscriptionSummaryAside";
import {
  BENEFICIARIES_TITLE,
  DEFAULT_BENEFICIARIES,
} from "@/lib/subscription/beneficiary-form-text";
import { roleTitle } from "@/lib/subscription/person-form-text";
import {
  SIGNATURE_CONSENTS,
  SIGNATURE_CONSENTS_VERSION,
} from "@/lib/subscription/signature-consents";
import {
  formatBirthDate,
  SUBSCRIPTION_STEP_LABELS,
} from "@/lib/subscription/subscription-display";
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

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <QuotePageLayout
        progress={
          <ProgressBar
            currentStep={SIGNATURE_STEP}
            totalSteps={SUBSCRIPTION_STEP_LABELS.length}
            stepLabels={SUBSCRIPTION_STEP_LABELS}
            showContractStep
          />
        }
        aside={
          <SubscriptionSummaryAside
            productName={review.productName}
            lines={review.selection}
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

          <section className="space-y-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-bold text-brand-secondary">Personnes assurées</h2>
              <Link href={detailsPage} className="text-sm font-semibold text-brand-primary underline">
                Modifier
              </Link>
            </div>
            <ul className="divide-y divide-gray-100">
              {review.persons.map((person, index) => (
                <li key={`${person.role}-${index}`} className="space-y-1 py-3 text-sm">
                  <p className="font-semibold">{roleTitle(person.role)}</p>
                  <p>
                    {person.firstName} {person.lastName}, né(e) le{" "}
                    {formatBirthDate(person.birthDate)} à {person.birthPlace}
                  </p>
                  {person.phone && <p>Téléphone : {person.phone}</p>}
                  {person.idDocumentNumber && (
                    <p>N° de CNI ou de passeport : {person.idDocumentNumber}</p>
                  )}
                  {person.taxId && <p>NIU : {person.taxId}</p>}
                  {person.address && <p>Adresse : {person.address}</p>}
                  {person.occupation && <p>Profession : {person.occupation}</p>}
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-bold text-brand-secondary">{BENEFICIARIES_TITLE}</h2>
              <Link href={detailsPage} className="text-sm font-semibold text-brand-primary underline">
                Modifier
              </Link>
            </div>
            {review.beneficiaries.length === 0 ? (
              <p className="text-sm">
                Aucun bénéficiaire désigné : {DEFAULT_BENEFICIARIES}.
              </p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {review.beneficiaries.map((beneficiary, index) => (
                  <li key={index} className="flex justify-between gap-4 py-3 text-sm">
                    <span>
                      <span className="font-semibold">{beneficiary.fullName}</span> (
                      {beneficiary.relationship})
                    </span>
                    <span className="font-semibold">{beneficiary.sharePercent} %</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <ContractDocumentsSection
            subscriptionId={review.subscriptionId}
            generalTermsUrl={product.generalTerms.url}
          />

          <SignatureConsentForm
            subscriptionId={review.subscriptionId}
            consents={SIGNATURE_CONSENTS}
            phoneMasked={review.signaturePhoneMasked}
            reviewHash={computeReviewHash(review, SIGNATURE_CONSENTS_VERSION)}
            generalTermsUrl={product.generalTerms.url}
          />
        </div>
      </QuotePageLayout>
    </div>
  );
}