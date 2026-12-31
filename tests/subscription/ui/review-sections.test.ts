import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BeneficiariesReview, PersonsReview } from "@/components/Subscription/ReviewSections";
import type { ReviewPerson } from "@/server/subscription/review/build-review";

/** Invented data. */
const HOLDER: ReviewPerson = {
  role: "POLICYHOLDER",
  firstName: "Awa",
  lastName: "Essai",
  birthDate: "1990-05-12",
  birthPlace: "Douala",
  phone: "+237690000002",
  idDocumentNumber: "CNI123",
  taxId: null,
  address: "Rue 12, Akwa, Douala",
  occupation: "Commerçante",
};
const CHILD: ReviewPerson = {
  ...HOLDER,
  role: "CHILD",
  firstName: "Paul",
  phone: null,
  idDocumentNumber: null,
  address: null,
  occupation: null,
};

const persons = (...list: ReviewPerson[]) =>
  renderToStaticMarkup(createElement(PersonsReview, { persons: list, editHref: "/edit" }));

describe("PersonsReview", () => {
  it("shows the person, the role and the details", () => {
    const html = persons(HOLDER);
    for (const text of ["AE", "Awa Essai", "Assuré principal", "Né(e) le 12/05/1990 à Douala"]) {
      expect(html).toContain(text);
    }
    expect(html).toContain("Rue 12, Akwa, Douala");
    expect(html).toContain("Commerçante");
  });

  it("hides a detail that is not filled in", () => {
    expect(persons(HOLDER)).not.toContain("NIU");
    expect(persons({ ...HOLDER, taxId: "P0123456" })).toContain("NIU");
    // Nothing to detail: no empty block under the name.
    expect(persons(CHILD)).not.toContain("<dl");
  });
});

describe("PersonsReview, for a child who is not insured", () => {
  it("names the child as the beneficiary", () => {
    const html = renderToStaticMarkup(
      createElement(PersonsReview, {
        persons: [HOLDER, CHILD],
        beneficiaryRole: "CHILD",
        editHref: "/edit",
      }),
    );
    expect(html).toContain("Assuré et bénéficiaire");
    expect(html).toContain("Enfant bénéficiaire");
    expect(html).not.toContain("Personnes assurées");
  });
});

describe("BeneficiariesReview", () => {
  it("shows each beneficiary with the share", () => {
    const render = (beneficiaries: Parameters<typeof BeneficiariesReview>[0]["beneficiaries"]) =>
      renderToStaticMarkup(
        createElement(BeneficiariesReview, { beneficiaries, editHref: "/edit" }),
      );
    const html = render([{ fullName: "Marie Essai", relationship: "Mère", sharePercent: 100 }]);
    expect(html).toContain("Marie Essai");
    expect(html).toContain("Mère");
    expect(html).toContain("100 %");
  });
});
