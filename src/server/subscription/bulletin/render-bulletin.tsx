import "server-only";

import { renderToBuffer } from "@react-pdf/renderer";

import { readLogo } from "../receipt/render-receipt";
import type { Bulletin } from "./build-bulletin";
import { BulletinDocument } from "./BulletinDocument";

export const BULLETIN_FILENAME = "bulletin-souscription.pdf";

export async function renderBulletin(bulletin: Bulletin): Promise<Buffer> {
  return renderToBuffer(<BulletinDocument bulletin={bulletin} logo={await readLogo()} />);
}
