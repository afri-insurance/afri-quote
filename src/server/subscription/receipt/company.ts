import path from "node:path";

type LogoSize = { width: number; height: number };

/** Company shown at the top of a PDF or of an email. */
export interface Company {
  legalName: string;
  registration: string;
  approval: string;
  address: string;
  phone: string;
  email: string;
  logo: { path: string; pdf: LogoSize; email: LogoSize };
}

const CONTACT = {
  address: "Boulevard de la Liberté, Akwa, à côté de l'hôtel La Falaise, Douala, Cameroun",
  phone: "+237 681 07 14 14 / 689 14 14 14",
} as const;

// Both companies have the same details as in the footer of the website.
// Each logo path is written in one piece so that the build ships the file
// with the server code.

/** AFRILIFE, the life insurance company: online subscription. */
export const COMPANY: Company = {
  ...CONTACT,
  legalName: "AFRILIFE INSURANCE S.A",
  registration: "RCCM : CM-DLA-01-2025-B14-00002",
  approval: "Agrément CIMA : 0000620/MINFI du 11/08/2025",
  email: "infos.life@afrilife-insurance.com",
  logo: {
    path: path.join(process.cwd(), "public/images/logo/logo-afri-life.png"),
    pdf: { width: 62, height: 70 },
    email: { width: 88, height: 100 },
  },
};

/** AFRI INSURANCE, the non-life company: car claims. */
export const AFRI_INSURANCE: Company = {
  ...CONTACT,
  legalName: "AFRI INSURANCE S.A",
  registration: "RCCM : CM-DLA-01-2025-M-05989",
  approval: "Agrément CIMA : 0000627/MINFI du 11/08/2025",
  email: "infos@afri-insurance.com",
  logo: {
    path: path.join(process.cwd(), "public/images/logo/logo-afri-insurance.png"),
    pdf: { width: 115, height: 64 },
    email: { width: 162, height: 90 },
  },
};

export const BRAND_COLORS = { primary: "#e74f1c", secondary: "#673089" } as const;
