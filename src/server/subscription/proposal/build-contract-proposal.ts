import { formatAutoAmount } from "@/lib/auto/format-auto-amount";
import { DEFAULT_BENEFICIARIES, SCHOOL_LABEL } from "@/lib/subscription/beneficiary-form-text";
import { formatBirthDate } from "@/lib/subscription/subscription-display";

import type { SubscriptionPageData } from "../load-subscription-page";
import type { SelectionLine } from "../pricing/describe-selection";
import type { ContractProposalConfig, ProductConfig, ProposalSection } from "../products/types";
import { roleLabel } from "../receipt/build-receipt";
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
  labels: ContractProposalConfig["labels"];
  /** Policyholder first, then spouse, parent and children. */
  insured: { roleLabel: string; fullName: string; birth: string; capital: string }[];
  /** Then the heirs set by law, as in the official model of Hemlé, or the school of the child. */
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

/** The customer did not give it: never invented. */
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
  const result = buildSubscriptionReview(subscription, product, today);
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
  const beneficiaryRole = product?.beneficiaryRole;
  const lines = review.persons.map((person) => ({
    role: person.role,
    roleLabel: roleLabel(person.role, beneficiaryRole),
    fullName: `${person.lastName} ${person.firstName}`,
    birth: `${formatBirthDate(person.birthDate)}\n${person.birthPlace}`,
  }));
  const beneficiaries = beneficiaryRole
    ? [
        ...lines
          .filter((line) => line.role === beneficiaryRole)
          .map((line) => ({ label: line.roleLabel, value: `${line.fullName}\n${line.birth}` })),
        // The review makes sure that there is one.
        { label: SCHOOL_LABEL, value: review.beneficiaries[0].fullName },
      ]
    : [
        ...review.beneficiaries.map((beneficiary) => ({
          label: `${beneficiary.fullName} (${beneficiary.relationship})`,
          value: `${beneficiary.sharePercent} %`,
        })),
        { label: "À défaut de bénéficiaire", value: DEFAULT_BENEFICIARIES },
      ];
  return {
    ok: true,
    proposal: {
      title: config.title,
      reservation: config.reservation,
      version: review.documents.proposalVersion,
      generalTermsVersion: review.documents.generalTermsVersion,
      sections: config.sections,
      labels: config.labels,
      reference: review.subscriptionId,
      // Date in Cameroon, whatever the time zone of the server.
      editedOn: new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "short",
        timeZone: "Africa/Douala",
      }).format(today),
      subscriber: [
        { label: "Nom", value: subscriber.lastName },
        { label: "Prénoms", value: subscriber.firstName },
        { label: "Adresse", value: subscriber.address ?? NOT_PROVIDED },
        { label: "Email", value: subscription.customerEmail ?? NOT_PROVIDED },
        { label: "Téléphone", value: subscriber.phone ?? NOT_PROVIDED },
        { label: "Lieu de naissance", value: subscriber.birthPlace },
        {
          label: "N° de CNI ou de passeport",
          value: subscriber.idDocumentNumber ?? NOT_PROVIDED,
        },
        { label: "NIU", value: subscriber.taxId ?? NOT_PROVIDED },
        { label: "Profession", value: subscriber.occupation ?? NOT_PROVIDED },
      ],
      insured: lines
        .filter((line) => line.role !== beneficiaryRole)
        .map(({ role, ...line }) => ({
          ...line,
          capital: content.capitalByRole[role] ?? NOT_PROVIDED,
        })),
      beneficiaries,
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
