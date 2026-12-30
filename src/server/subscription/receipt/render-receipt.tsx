import "server-only";

import { readFile } from "node:fs/promises";

import { renderToBuffer } from "@react-pdf/renderer";

import type { Receipt } from "./build-receipt";
import { COMPANY } from "./company";
import { ReceiptDocument } from "./ReceiptDocument";

export const RECEIPT_FILENAME = "recu-souscription.pdf";

export function readLogo(company = COMPANY): Promise<Buffer> {
  return readFile(company.logo.path);
}

/** The same PDF is downloaded by the customer and attached to the emails. */
export async function renderReceipt(receipt: Receipt): Promise<Buffer> {
  return renderToBuffer(<ReceiptDocument receipt={receipt} logo={await readLogo()} />);
}
