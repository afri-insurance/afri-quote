import { expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  buildClaimContent,
  CLAIM_TEXT_FIELDS,
  type ClaimTexts,
} from "@/server/claims/claim-content";
import { renderClaim } from "@/server/claims/render-claim";
import { readLogo } from "@/server/subscription/receipt/render-receipt";

const TEXTS = Object.fromEntries(
  CLAIM_TEXT_FIELDS.map((field) => [field, `${field}\nŊgono`]),
) as ClaimTexts;

const render = async (texts: ClaimTexts) =>
  renderClaim(
    buildClaimContent(texts, {
      receivedOn: "30/12/2026",
      files: [["Constat amiable", "constat.pdf"]],
      omittedFiles: ["photo.jpg"],
    }),
    await readLogo(),
  );
const countPages = (pdf: Buffer) => pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length;

it("makes a real PDF, even when a description is longer than a page", async () => {
  const pdf = await render(TEXTS);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");

  const long = await render({ ...TEXTS, circumstances: "Choc au carrefour. ".repeat(500) });
  expect(countPages(long)).toBeGreaterThan(countPages(pdf)!);
});
