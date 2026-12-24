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
      phone: null,
      idDocumentNumber: null,
    },
    {
      role: "POLICYHOLDER",
      firstName: "Éloïse",
      lastName: "Essai",
      birthDate: "1990-05-12",
      phone: "+237690000002",
      idDocumentNumber: "CNI123",
    },
  ],
};
