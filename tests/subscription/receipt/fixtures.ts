import type { PaidSubscription } from "@/server/subscription/receipt/build-receipt";

/** Invented data. */
export const PAID_SUBSCRIPTION: PaidSubscription = {
  subscriptionId: "sub-1",
  productId: "hemle",
  selection: { formula: "CAPI", option: "CONFORT", withChild: true },
  amount: 45000,
  channel: "om",
  paymentPhone: "+237690000001",
  ptn: "PTN-9",
  // 00:30 the next day in Douala.
  paidAt: new Date("2026-12-24T23:30:00Z"),
  customerEmail: "client@example.com",
  persons: [
    {
      role: "CHILD",
      firstName: "Paul",
      lastName: "Essai",
      birthDate: "2010-02-03",
      birthPlace: "Bafoussam",
      phone: null,
      idDocumentNumber: null,
      taxId: null,
      address: null,
      occupation: null,
    },
    {
      role: "POLICYHOLDER",
      firstName: "Éloïse",
      lastName: "Essai",
      birthDate: "1990-05-12",
      birthPlace: "Bafoussam",
      phone: "+237690000002",
      idDocumentNumber: "CNI123",
      taxId: "P0123456",
      address: "Rue 12, Akwa, Douala",
      occupation: "Commerçante",
    },
  ],
  beneficiaries: [{ fullName: "Marie Essai", relationship: "Mère", sharePercent: 100 }],
  generalTermsVersion: "hemle-cg-provisoire-1",
};
