import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";

import { authOptions } from "@/auth";
import { QuotePageLayout } from "@/components/Quote/layout/QuotePageLayout";
import { ProgressBar } from "@/components/Quote/wizard/ProgressBar";
import { InsuredPersonsForm } from "@/components/Subscription/InsuredPersonsForm";
import { SubscriptionSummaryAside } from "@/components/Subscription/SubscriptionSummaryAside";
import { CONTRACT_NOTICE } from "@/lib/subscription/contract-notice";
import { ageHint, roleTitle } from "@/lib/subscription/person-form-text";
import { SUBSCRIPTION_STEP_LABELS } from "@/lib/subscription/subscription-display";
import { loadOwnedSubscription } from "@/server/subscription/load-subscription-page";
import { getAgeRules } from "@/server/subscription/persons/age-rules";
import { getRequiredRoles } from "@/server/subscription/persons/required-roles";
import { describeSelection } from "@/server/subscription/pricing/describe-selection";
import { getProduct } from "@/server/subscription/products";
import type { SubscriptionStatus } from "@/server/subscription/statuses";

export const metadata: Metadata = {
  title: "Ma souscription | Afri Insurance",
  robots: { index: false, follow: false },
};

/** Step highlighted in the progress bar for each status. */
const CURRENT_STEP: Record<SubscriptionStatus, number> = {
  DRAFT: 2,
  DETAILS_COMPLETED: 2,
  SIGNED: 4,
  PAYMENT_PENDING: 4,
  PAID: 5,
  CONTRACT_ISSUED: 5,
  CANCELLED: 0,
};

/** Link to the payment page, when there is something to do there. */
const PAYMENT_LINK_LABELS: Partial<Record<SubscriptionStatus, string>> = {
  SIGNED: "Passer au paiement",
  PAYMENT_PENDING: "Suivre mon paiement",
  PAID: "Télécharger mon reçu",
};

/** Message shown once the persons can no longer be changed. */
const LOCKED_MESSAGES: Partial<Record<SubscriptionStatus, string>> = {
  SIGNED: "Votre demande est signée. Il ne reste plus que le paiement.",
  PAYMENT_PENDING: "Votre paiement est en cours de traitement.",
  PAID: `Votre paiement est confirmé. ${CONTRACT_NOTICE}`,
  CONTRACT_ISSUED: "Votre contrat est émis. Vous l'avez reçu par email.",
  CANCELLED: "Cette souscription a été abandonnée.",
};

export default async function SubscriptionPage({
  params,
}: {
  params: Promise<{ subscriptionId: string }>;
}) {
  const { subscriptionId } = await params;

  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    const back = `/souscription/${encodeURIComponent(subscriptionId)}`;
    redirect(`/auth/signin?callbackUrl=${encodeURIComponent(back)}`);
  }

  // Someone else's subscription is "not found", like an unknown one.
  const subscription = await loadOwnedSubscription(subscriptionId, userId);
  if (!subscription) {
    notFound();
  }

  const product = getProduct(subscription.productId);
  const summary = describeSelection(subscription.productId, subscription.selection) ?? [];
  const roles = getRequiredRoles(subscription.productId, subscription.selection) ?? [];
  const ageRules = product ? getAgeRules(product, subscription.selection) : {};
  const isEditable =
    subscription.status === "DRAFT" || subscription.status === "DETAILS_COMPLETED";

  const paymentLinkLabel = PAYMENT_LINK_LABELS[subscription.status];

  const initialValues = Object.fromEntries(
    subscription.persons.map((person) => [
      person.role,
      {
        firstName: person.firstName,
        lastName: person.lastName,
        birthDate: person.birthDate,
        birthPlace: person.birthPlace ?? "",
        phone: person.phone ?? "",
        idDocumentNumber: person.idDocumentNumber ?? "",
        taxId: person.taxId ?? "",
        address: person.address ?? "",
        occupation: person.occupation ?? "",
      },
    ]),
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <QuotePageLayout
        progress={
          <ProgressBar
            currentStep={CURRENT_STEP[subscription.status]}
            totalSteps={SUBSCRIPTION_STEP_LABELS.length}
            stepLabels={SUBSCRIPTION_STEP_LABELS}
            showReceiptStep
          />
        }
        aside={
          <SubscriptionSummaryAside
            productName={product?.name ?? subscription.productId}
            lines={summary}
            premiumLabel={product?.premiumLabel}
            premiumAmount={subscription.premiumAmount}
          />
        }
      >
        <div className="space-y-4">
          <h1 className="text-2xl font-bold text-brand-secondary">Vos informations</h1>
                    {isEditable ? (
            <InsuredPersonsForm
              subscriptionId={subscription.id}
              blocks={roles.map((role) => ({
                role,
                title: roleTitle(role, product?.beneficiaryRole),
                ageHint: ageHint(ageRules[role]),
              }))}
              asksBeneficiaries={!product?.beneficiaryRole}
              initialValues={initialValues}
              initialBeneficiaries={subscription.beneficiaries.map((beneficiary) => ({
                ...beneficiary,
                sharePercent: String(beneficiary.sharePercent),
              }))}
              alreadySaved={subscription.status === "DETAILS_COMPLETED"}
            />
          ) : (
            <div className="space-y-3 rounded-lg border border-gray-200 bg-white p-4 text-sm">
              <p>{LOCKED_MESSAGES[subscription.status]}</p>
              {paymentLinkLabel && (
                <Link
                  href={`/souscription/${encodeURIComponent(subscription.id)}/paiement`}
                  className="inline-block font-semibold text-brand-primary underline"
                >
                  {paymentLinkLabel}
                </Link>
              )}
            </div>
          )}
        </div>
      </QuotePageLayout>
    </div>
  );
}