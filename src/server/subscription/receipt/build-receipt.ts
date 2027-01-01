import { formatAutoAmount } from "@/lib/auto/format-auto-amount";

import type { Beneficiary } from "../beneficiaries/validate-beneficiaries";
import { describeSelection, type SelectionLine } from "../pricing/describe-selection";
import { getProduct } from "../products";
import { INSURED_ROLES, type InsuredRole } from "../products/types";
import { contractDates } from "./contract-dates";

/** A subscription that is paid, as saved in the database. */
export interface PaidSubscription {
  subscriptionId: string;
  productId: string;
  selection: unknown;
  /** Amount paid, in FCFA. */
  amount: number;
  channel: string;
  paymentPhone: string;
  /** Smobilpay reference. */
  ptn: string | null;
  paidAt: Date;
  customerEmail: string | null;
  persons: PaidPerson[];
  /** Empty: the heirs set by law. */
  beneficiaries: Beneficiary[];
  /** General terms accepted when signing, null for the first signatures. */
  generalTermsVersion: string | null;
}

export interface PaidPerson {
  role: string;
  firstName: string;
  lastName: string;
  /** "YYYY-MM-DD". */
  birthDate: string;
  /** Null if saved before it was asked. */
  birthPlace: string | null;
  /** Policyholder only. */
  phone: string | null;
  /** Policyholder only. */
  idDocumentNumber: string | null;
  /** NIU. Policyholder only, null if not given. */
  taxId: string | null;
  /** Policyholder only. Null if saved before it was asked. */
  address: string | null;
  /** Policyholder only. Null if saved before it was asked. */
  occupation: string | null;
}

/** What the receipt and the emails show, ready to print. */
export interface Receipt {
  /** Our subscription id. */
  reference: string;
  date: string;
  policyholder: PaidPerson;
  productName: string;
  selection: SelectionLine[];
  /** Policyholder first, then spouse, parent and children. */
  persons: (PaidPerson & { roleLabel: string; fullName: string })[];
  personsTitle: string;
  /** False when the product has its own beneficiary, who is among the persons. */
  hasNamedBeneficiaries: boolean;
  /** School that receives the benefit, null if the product has none. */
  school: string | null;
  /** Start of the contract, and end of the waiting period if there is one. */
  contractLines: SelectionLine[];
  amount: string;
  /** What the payment is for (see ProductConfig), null if there is nothing to say. */
  paymentNotice: string | null;
  paymentMethod: string;
  ptn: string;
}

const ROLE_LABELS: Record<string, string> = {
  POLICYHOLDER: "Assuré principal",
  SPOUSE: "Conjoint(e)",
  PARENT: "Parent",
  CHILD: "Enfant",
};

/** `beneficiaryRole`: see ProductConfig. */
export function roleLabel(role: string, beneficiaryRole?: InsuredRole): string {
  const label = ROLE_LABELS[role] ?? role;
  return role === beneficiaryRole ? `${label} bénéficiaire` : label;
}

export function personsTitle(beneficiaryRole?: InsuredRole): string {
  return beneficiaryRole ? "Assuré et bénéficiaire" : "Personnes assurées";
}

function roleOrder(role: string): number {
  return (INSURED_ROLES as readonly string[]).indexOf(role);
}

/** Date and time in Cameroon, whatever the time zone of the server. */
function formatPaidAt(date: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Africa/Douala",
  }).format(date);
}

/** Pure function. Throws if there is no policyholder (never the case once signed). */
export function buildReceipt(subscription: PaidSubscription): Receipt {
  const product = getProduct(subscription.productId);
  const persons = [...subscription.persons]
    .sort((a, b) => roleOrder(a.role) - roleOrder(b.role))
    .map((person) => ({
      ...person,
      roleLabel: roleLabel(person.role, product?.beneficiaryRole),
      fullName: `${person.firstName} ${person.lastName}`,
    }));
  const policyholder = persons.find((person) => person.role === "POLICYHOLDER");
  if (!policyholder) {
    throw new Error("The subscription has no policyholder.");
  }
  const waitingPeriodMonths = product?.contractProposal.waitingPeriodMonths ?? null;
  const dates = product && contractDates(subscription.paidAt, waitingPeriodMonths ?? 0);
  return {
    reference: subscription.subscriptionId,
    date: formatPaidAt(subscription.paidAt),
    policyholder,
    productName: product?.name ?? subscription.productId,
    selection: describeSelection(subscription.productId, subscription.selection) ?? [],
    persons,
    personsTitle: personsTitle(product?.beneficiaryRole),
    hasNamedBeneficiaries: !product?.beneficiaryRole,
    school: product?.beneficiaryRole
      ? (subscription.beneficiaries[0]?.fullName ?? null)
      : null,
    contractLines: dates
      ? [
          { label: "Date d'effet", value: dates.effectiveDate },
          ...(waitingPeriodMonths === null
            ? []
            : [{ label: "Fin du délai de carence", value: dates.waitingPeriodEnd }]),
        ]
      : [],
    amount: formatAutoAmount(subscription.amount, "FCFA"),
    paymentNotice: product?.paymentNotice ?? null,
    paymentMethod: subscription.channel === "om" ? "Orange Money" : "MTN Mobile Money",
    ptn: subscription.ptn ?? "non communiquée",
  };
}
