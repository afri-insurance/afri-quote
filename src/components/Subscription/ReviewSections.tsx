import type { ReactNode } from "react";
import Link from "next/link";

import AvatarText from "@/components/ui/avatar/AvatarText";
import Badge from "@/components/ui/badge/Badge";
import { BENEFICIARIES_TITLE, SCHOOL_LABEL } from "@/lib/subscription/beneficiary-form-text";
import { formatBirthDate } from "@/lib/subscription/subscription-display";
import type { Beneficiary } from "@/server/subscription/beneficiaries/validate-beneficiaries";
import type { InsuredRole } from "@/server/subscription/products/types";
import { personsTitle, roleLabel } from "@/server/subscription/receipt/build-receipt";
import type { ReviewPerson } from "@/server/subscription/review/build-review";

/** Same green as the completed steps of the progress bar. */
const VALUE_STYLE = "font-semibold text-[#6d9489]";

function ReviewSection({
  title,
  editHref,
  children,
}: {
  title: string;
  editHref: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-lg border border-gray-200 bg-white p-4 text-sm shadow-sm sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-bold text-brand-secondary">{title}</h2>
        <Link href={editHref} className="font-semibold text-brand-primary underline">
          Modifier
        </Link>
      </div>
      {children}
    </section>
  );
}

function PersonCard({
  person,
  beneficiaryRole,
  school,
}: {
  person: ReviewPerson;
  beneficiaryRole?: InsuredRole;
  school?: string;
}) {
  const details = [
    { label: "Téléphone", value: person.phone },
    { label: "N° de CNI ou de passeport", value: person.idDocumentNumber },
    { label: "NIU", value: person.taxId },
    { label: "Adresse", value: person.address },
    { label: "Profession", value: person.occupation },
    { label: SCHOOL_LABEL, value: person.role === beneficiaryRole ? school : null },
  ].filter((detail) => detail.value);

  return (
    <li className="space-y-4 rounded-lg border border-gray-200 p-4">
      <div className="flex items-center gap-3">
        <div aria-hidden>
          <AvatarText
            name={`${person.firstName[0]} ${person.lastName[0]}`}
            className="shrink-0 bg-brand-secondary! text-white!"
          />
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-base font-bold wrap-anywhere">
              {person.firstName} {person.lastName}
            </p>
            <Badge size="sm" color="light">
              {roleLabel(person.role, beneficiaryRole)}
            </Badge>
          </div>
          <p className="text-gray-600 wrap-anywhere">
            Né(e) le {formatBirthDate(person.birthDate)} à {person.birthPlace}
          </p>
        </div>
      </div>
      {details.length > 0 && (
        <dl className="grid grid-cols-1 gap-4 border-t border-gray-200 pt-4 sm:grid-cols-2">
          {details.map((detail) => (
            <div key={detail.label} className="min-w-0">
              <dt className="text-xs text-gray-500">{detail.label}</dt>
              <dd className={`mt-0.5 wrap-anywhere ${VALUE_STYLE}`}>{detail.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

/**
 * Persons of the contract, as reviewed before signing. `beneficiaryRole`: see
 * ProductConfig; `school`: the one of this person.
 */
export function PersonsReview({
  persons,
  beneficiaryRole,
  school,
  editHref,
}: {
  persons: readonly ReviewPerson[];
  beneficiaryRole?: InsuredRole;
  school?: string;
  editHref: string;
}) {
  return (
    <ReviewSection title={personsTitle(beneficiaryRole)} editHref={editHref}>
      <ul className="space-y-4">
        {persons.map((person, index) => (
          <PersonCard
            key={index}
            person={person}
            beneficiaryRole={beneficiaryRole}
            school={school}
          />
        ))}
      </ul>
    </ReviewSection>
  );
}

/** Beneficiaries, as reviewed before signing. */
export function BeneficiariesReview({
  beneficiaries,
  editHref,
}: {
  beneficiaries: readonly Beneficiary[];
  editHref: string;
}) {
  return (
    <ReviewSection title={BENEFICIARIES_TITLE} editHref={editHref}>
      <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 px-4">
        {beneficiaries.map((beneficiary, index) => (
          <li key={index} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0 wrap-anywhere">
              <p className="text-base font-bold">{beneficiary.fullName}</p>
              <p className="text-gray-600">{beneficiary.relationship}</p>
            </div>
            <span className="shrink-0">
              <Badge color="light">
                <span className={VALUE_STYLE}>{beneficiary.sharePercent} %</span>
              </Badge>
            </span>
          </li>
        ))}
      </ul>
    </ReviewSection>
  );
}
