import { Children, createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ClaimsFormStep2 } from "@/components/Claims/sections/ClaimsFormStep2";
import { ADVERSE_INSURERS } from "@/lib/claims/insurers";
import { type ClaimsDeclarationFormData, EMPTY_CLAIMS_FORM } from "@/types/claims";

type Props = Record<string, unknown> & { children?: ReactNode };

const COMPLETE: ClaimsDeclarationFormData = {
  ...EMPTY_CLAIMS_FORM,
  adverseName: "Paul Essomba",
  adversePlate: "CE 987 ZZ",
  circumstances: "Choc",
  damageInsuredVehicle: "Aile",
  damageAdverseVehicle: "Pare-chocs",
  insuranceCertificateNumber: "ATT-42",
  photos: [new File(["x"], "photo.jpg", { type: "image/jpeg" })],
};

const propsFor = (form = COMPLETE) => ({
  form,
  onChange: vi.fn(),
  onBack: vi.fn(),
  onSubmit: vi.fn(),
});

/** Props of the first element with this prop, anywhere in the form. */
function findProps(node: ReactNode, matches: (props: Props) => boolean): Props | null {
  for (const child of Children.toArray(node)) {
    if (!isValidElement(child)) continue;
    const { props } = child as ReactElement<Props>;
    const found = matches(props) ? props : findProps(props.children, matches);
    if (found) return found;
  }
  return null;
}

describe("adverse insurer", () => {
  it("is a list that starts empty and ends with the two general answers", () => {
    const html = renderToStaticMarkup(createElement(ClaimsFormStep2, propsFor()));
    const select = /<select id="claims-adverse-insurer".*?<\/select>/.exec(html)?.[0] ?? "";
    const labels = [...select.matchAll(/<option[^>]*>(.*?)<\/option>/g)].map(([, label]) =>
      label.replace("&amp;", "&").replace("&#x27;", "'"),
    );
    expect(labels).toEqual(["— Sélectionner —", ...ADVERSE_INSURERS]);
    expect(labels).toHaveLength(21);
    expect(labels.slice(-2)).toEqual(["Autre", "Non assuré / je ne sais pas"]);
  });

  it("fills adverseInsurer with the company chosen", () => {
    const props = propsFor();
    const select = findProps(ClaimsFormStep2(props), ({ id }) => id === "claims-adverse-insurer");
    (select?.onChange as (value: string) => void)("AXA Cameroun");
    expect(props.onChange).toHaveBeenCalledWith({ adverseInsurer: "AXA Cameroun" });
  });

  it("never blocks the declaration when it is empty", () => {
    const isBlocked = (form: ClaimsDeclarationFormData) =>
      findProps(ClaimsFormStep2(propsFor(form)), ({ nextLabel }) => nextLabel === "Envoyer")
        ?.nextDisabled;
    expect(isBlocked(COMPLETE)).toBe(false);
    expect(isBlocked({ ...COMPLETE, adverseName: "" })).toBe(true);
  });
});
