import type { Metadata } from "next";
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";

import { authOptions } from "@/auth";
import { QuotePageLayout } from "@/components/Quote/layout/QuotePageLayout";
import { ProgressBar } from "@/components/Quote/wizard/ProgressBar";
import { InsuredPersonsForm } from "@/components/Subscription/InsuredPersonsForm";
import { SubscriptionSummaryAside } from "@/components/Subscription/SubscriptionSummaryAside";
import { ageHint } from "@/lib/subscription/person-form-text";
import { SUBSCRIPTION_STEP_LABELS } from "@/lib/subscription/subscription-display";
import { loadOwnedSubscription } from "@/server/subscription/load-subscription-page";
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

/** Message shown once the persons can no longer be changed. */
const LOCKED_MESSAGES: Partial<Record<SubscriptionStatus, string>> = {
  SIGNED: "Votre demande est signée. Le paiement arrive bientôt.",
  PAYMENT_PENDING: "Votre paiement est en cours de traitement.",
  PAID: "Votre paiement est confirmé. Votre contrat est en préparation.",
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
  const isEditable =
    subscription.status === "DRAFT" || subscription.status === "DETAILS_COMPLETED";

  const initialValues = Object.fromEntries(
    subscription.persons.map((person) => [
      person.role,
      {
        firstName: person.firstName,
        lastName: person.lastName,
        birthDate: person.birthDate,
        phone: person.phone ?? "",
        idDocumentNumber: person.idDocumentNumber ?? "",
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
            showContractStep
          />
        }
        aside={
          <SubscriptionSummaryAside
            productName={product?.name ?? subscription.productId}
            lines={summary}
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
                ageHint: ageHint(product?.ageRules[role]),
              }))}
              initialValues={initialValues}
              alreadySaved={subscription.status === "DETAILS_COMPLETED"}
            />
          ) : (
            <p className="rounded-lg border border-gray-200 bg-white p-4 text-sm">
              {LOCKED_MESSAGES[subscription.status]}
            </p>
          )}
        </div>
      </QuotePageLayout>
    </div>
  );
}