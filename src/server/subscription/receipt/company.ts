import path from "node:path";

/**
 * Company shown on the receipt and in the emails. Same details as the footer
 * of the website: change them here only.
 */
export const COMPANY = {
  legalName: "AFRILIFE INSURANCE S.A",
  registration: "RCCM : CM-DLA-01-2025-B14-00002",
  approval: "Agrément CIMA : 0000620/MINFI du 11/08/2025",
  address: "Boulevard de la Liberté, Akwa, à côté de l'hôtel La Falaise, Douala, Cameroun",
  phone: "+237 681 07 14 14 / 689 14 14 14",
  email: "infos.life@afrilife-insurance.com",
} as const;

export const BRAND_COLORS = { primary: "#e74f1c", secondary: "#673089" } as const;

/** Written in one piece so that the build ships the file with the server code. */
export const LOGO_PATH = path.join(process.cwd(), "public/images/logo/logo-afri-life.png");
