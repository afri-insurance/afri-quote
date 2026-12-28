import "server-only";

import { renderToBuffer } from "@react-pdf/renderer";

import { readLogo } from "../receipt/render-receipt";
import type { ContractProposal } from "./build-contract-proposal";
import { ContractProposalDocument } from "./ContractProposalDocument";

export const CONTRACT_PROPOSAL_FILENAME = "proposition-de-contrat.pdf";

export async function renderContractProposal(proposal: ContractProposal): Promise<Buffer> {
  return renderToBuffer(
    <ContractProposalDocument proposal={proposal} logo={await readLogo()} />,
  );
}
