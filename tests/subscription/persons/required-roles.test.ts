import { describe, expect, it } from "vitest";

import { getRequiredRoles } from "@/server/subscription/persons/required-roles";

describe("getRequiredRoles (Afri Hemlé)", () => {
  it.each([
    [{ formula: "CAPI", withChild: false }, ["POLICYHOLDER"]],
    [{ formula: "COUPLE", withChild: false }, ["POLICYHOLDER", "SPOUSE"]],
    [{ formula: "DUO_PARENT", withChild: false }, ["POLICYHOLDER", "PARENT"]],
    [{ formula: "CAPI", withChild: true }, ["POLICYHOLDER", "CHILD"]],
  ])("asks for the right persons: %o", (selection, expected) => {
    expect(getRequiredRoles("hemle", selection)).toEqual(expected);
  });

  it.each([
    null,
    { formula: "GOLD", withChild: false },
    { formula: "CAPI" },
    { formula: "constructor", withChild: false },
  ])("rejects an invalid selection: %o", (selection) => {
    expect(getRequiredRoles("hemle", selection)).toBeNull();
  });

  it("knows no other product yet", () => {
    expect(getRequiredRoles("mrh", { formula: "CAPI", withChild: false })).toBeNull();
  });
});