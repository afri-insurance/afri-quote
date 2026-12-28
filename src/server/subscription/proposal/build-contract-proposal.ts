import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import { DEFAULT_BENEFICIARIES } from "@/lib/subscription/beneficiary-form-text";
import { formatBirthDate } from "@/lib/subscription/subscription-display";

import type { SubscriptionPageData } from "../load-subscription-page";
import type { SelectionLine } from "../pricing/describe-selection";
import type { ProductConfig, ProposalSection } from "../products/types";
import { ROLE_LABELS } from "../receipt/build-receipt";
import { type BuildReviewError, buildSubscriptionReview } from "../review/build-review";

/** The contract proposal, ready to print. */
export interface ContractProposal {
  title: string;
  reservation: string;
  version: string;
  generalTermsVersion: string;
  sections: readonly ProposalSection[];
  reference: string;
  editedOn: string;
  subscriber: SelectionLine[];
  /** Policyholder first, then spouse, parent and children. */
  insured: { roleLabel: string; fullName: string; birth: string; capital: string }[];
  /** Never empty: the heirs set by law when the customer names nobody. */
  beneficiaries: SelectionLine[];
  purpose: string;
  contractLife: readonly SelectionLine[];
  guarantees: { label: string; capital: string; premium: string }[];
  total: string;
  legalNotices: readonly string[];
}

export type BuildContractProposalResult =
  | { ok: true; proposal: ContractProposal }
  | { ok: false; error: BuildReviewError | "PREMIUM_MISMATCH" };

/** The customer did not give it, or is not asked for it: never invented. */
const NOT_PROVIDED = "À préciser";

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
  const total = content.guarantees.reduce((sum, line) => sum + line.premium, 0);
  if (total !== review.premiumAmount) {
    return { ok: false, error: "PREMIUM_MISMATCH" };
  }

  // The review puts the policyholder first.
  const subscriber = review.persons[0];
  return {
    ok: true,
    proposal: {
      title: config.title,
      reservation: config.reservation,
      version: review.documents.proposalVersion,
      generalTermsVersion: review.documents.generalTermsVersion,
      sections: config.sections,
      reference: review.subscriptionId,
      // Date in Cameroon, whatever the time zone of the server.
      editedOn: new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "short",
        timeZone: "Africa/Douala",
      }).format(today),
      subscriber: [
        { label: "Nom", value: subscriber.lastName },
        { label: "Prénoms", value: subscriber.firstName },
        // Not asked by the website yet.
        { label: "Adresse", value: NOT_PROVIDED },
        { label: "Email", value: subscription.customerEmail ?? NOT_PROVIDED },
        { label: "Téléphone", value: subscriber.phone ?? NOT_PROVIDED },
        { label: "Lieu de naissance", value: subscriber.birthPlace },
        {
          label: "N° de CNI ou de passeport",
          value: subscriber.idDocumentNumber ?? NOT_PROVIDED,
        },
        { label: "NIU", value: subscriber.taxId ?? NOT_PROVIDED },
        // Not asked by the website yet.
        { label: "Profession", value: NOT_PROVIDED },
      ],
      insured: review.persons.map((person) => ({
        roleLabel: ROLE_LABELS[person.role] ?? person.role,
        fullName: `${person.lastName} ${person.firstName}`,
        birth: `${formatBirthDate(person.birthDate)}\n${person.birthPlace}`,
        capital: content.capitalByRole[person.role] ?? NOT_PROVIDED,
      })),
      beneficiaries:
        review.beneficiaries.length === 0
          ? [{ label: "À défaut de désignation", value: DEFAULT_BENEFICIARIES }]
          : review.beneficiaries.map((beneficiary) => ({
              label: `${beneficiary.fullName} (${beneficiary.relationship})`,
              value: `${beneficiary.sharePercent} %`,
            })),
      purpose: config.purpose,
      contractLife: config.contractLife,
      guarantees: content.guarantees.map((guarantee) => ({
        ...guarantee,
        premium: amountText(guarantee.premium),
      })),
      total: amountText(total),
      legalNotices: config.legalNotices,
    },
  };
}
