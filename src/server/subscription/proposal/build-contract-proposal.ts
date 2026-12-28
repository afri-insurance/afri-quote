import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import { formatBirthDate } from "@/lib/subscription/subscription-display";

import type { SubscriptionPageData } from "../load-subscription-page";
import type { SelectionLine } from "../pricing/describe-selection";
import type { ProductConfig, ProposalSection } from "../products/types";
import { ROLE_LABELS } from "../receipt/build-receipt";
import { type BuildReviewError, buildSubscriptionReview } from "../review/build-review";

/** The contract proposal, ready to print. */
export interface ContractProposal {
  title: string;
  version: string;
  generalTermsVersion: string;
  sections: readonly ProposalSection[];
  productName: string;
  description: string;
  general: SelectionLine[];
  /** Policyholder first, then spouse, parent and children. */
  insured: { roleLabel: string; fullName: string; details: string }[];
  characteristics: SelectionLine[];
  guarantees: { label: string; capital: string; deductible: string; premium: string }[];
  premiumLines: SelectionLine[];
  total: string;
  legalNotices: readonly string[];
}

export type BuildContractProposalResult =
  | { ok: true; proposal: ContractProposal }
  | { ok: false; error: BuildReviewError | "PREMIUM_MISMATCH" };

const amountText = (amount: number) => formatAutoAmount(amount, "FCFA");

/**
 * Builds the document the customer reads before signing, from the same review
 * as the signature page. Pure function: the caller checks the ownership.
 */
export function buildContractProposal(
  subscription: SubscriptionPageData,
  product: ProductConfig | null,
  today: Date,
): BuildContractProposalResult {
  const result = buildSubscriptionReview(subscription, product);
  if (!result.ok) {
    return result;
  }
  const { review } = result;
  const config = product?.contractProposal;
  const content = config?.describe(subscription.selection);
  if (!config || !content) {
    return { ok: false, error: "INVALID_DATA" };
  }

  // The rates changed since the quote: never print lines that do not add up
  // to what the customer will pay.
  const total = content.premiumLines.reduce((sum, line) => sum + line.amount, 0);
  if (total !== review.premiumAmount) {
    return { ok: false, error: "PREMIUM_MISMATCH" };
  }

  return {
    ok: true,
    proposal: {
      title: config.title,
      version: review.documents.proposalVersion,
      generalTermsVersion: review.documents.generalTermsVersion,
      sections: config.sections,
      productName: review.productName,
      description: config.description,
      general: [
        { label: "Référence de la demande", value: review.subscriptionId },
        {
          label: "Date d'édition",
          // Date in Cameroon, whatever the time zone of the server.
          value: new Intl.DateTimeFormat("fr-FR", {
            dateStyle: "short",
            timeZone: "Africa/Douala",
          }).format(today),
        },
        ...config.generalLines,
      ],
      insured: review.persons.map((person) => ({
        roleLabel: ROLE_LABELS[person.role] ?? person.role,
        fullName: `${person.firstName} ${person.lastName}`,
        details: [
          `Né(e) le ${formatBirthDate(person.birthDate)}`,
          person.phone && `Tél. : ${person.phone}`,
          person.idDocumentNumber && `CNI ou passeport : ${person.idDocumentNumber}`,
        ]
          .filter(Boolean)
          .join("\n"),
      })),
      characteristics: content.characteristics,
      guarantees: content.guarantees.map((guarantee) => ({
        ...guarantee,
        premium: amountText(guarantee.premium),
      })),
      premiumLines: content.premiumLines.map((line) => ({
        label: line.label,
        value: amountText(line.amount),
      })),
      total: amountText(total),
      legalNotices: config.legalNotices,
    },
  };
}
