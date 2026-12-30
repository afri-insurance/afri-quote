import "server-only";

import { renderToBuffer } from "@react-pdf/renderer";

import type { ClaimContent } from "./claim-content";
import { ClaimDocument } from "./ClaimDocument";

export async function renderClaim(claim: ClaimContent, logo: Buffer): Promise<Buffer> {
  return renderToBuffer(<ClaimDocument claim={claim} logo={logo} />);
}
