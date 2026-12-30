import { readField } from "../read-field";
import { readEtudesSelection } from "../products/etudes-selection";
import type { InsuredRole } from "../products/types";

/** Persons covered by each Afri Hemlé formula (sales sheet). */
const HEMLE_FORMULA_ROLES: ReadonlyMap<string, readonly InsuredRole[]> =
  new Map([
    ["CAPI", ["POLICYHOLDER"]],
    ["COUPLE", ["POLICYHOLDER", "SPOUSE"]],
    ["DUO_PARENT", ["POLICYHOLDER", "PARENT"]],
  ]);

/** Persons to fill in for an Afri Hemlé selection, or null if invalid. */
function hemleRequiredRoles(selection: unknown): InsuredRole[] | null {
  const formula = readField(selection, "formula");
  const withChild = readField(selection, "withChild");
  if (typeof formula !== "string" || typeof withChild !== "boolean") {
    return null;
  }
  const roles = HEMLE_FORMULA_ROLES.get(formula);
  if (!roles) {
    return null;
  }
  return withChild ? [...roles, "CHILD"] : [...roles];
}

/** Afrikids Etudes: the insured parent or guardian, and the child. */
function etudesRequiredRoles(selection: unknown): InsuredRole[] | null {
  return readEtudesSelection(selection) ? ["POLICYHOLDER", "CHILD"] : null;
}

const REQUIRED_ROLES: ReadonlyMap<
  string,
  (selection: unknown) => InsuredRole[] | null
> = new Map([
  ["hemle", hemleRequiredRoles],
  ["etudes", etudesRequiredRoles],
]);

/**
 * Persons the customer must fill in, from the product and the stored
 * selection. Returns null if the product or the selection is unknown.
 */
export function getRequiredRoles(
  productId: string,
  selection: unknown,
): InsuredRole[] | null {
  const rolesFor = REQUIRED_ROLES.get(productId);
  return rolesFor ? rolesFor(selection) : null;
}