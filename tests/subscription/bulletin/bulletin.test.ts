import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { buildBulletin } from "@/server/subscription/bulletin/build-bulletin";
import { BulletinDocument } from "@/server/subscription/bulletin/BulletinDocument";
import { renderBulletin } from "@/server/subscription/bulletin/render-bulletin";
import { buildReceipt, type PaidSubscription } from "@/server/subscription/receipt/build-receipt";
import { COMPANY } from "@/server/subscription/receipt/company";

import { PAID_SUBSCRIPTION } from "../receipt/fixtures";

const bulletinOf = (subscription: PaidSubscription = PAID_SUBSCRIPTION) =>
  buildBulletin(subscription, buildReceipt(subscription));
const rowsOf = (title: string, subscription?: PaidSubscription) =>
  bulletinOf(subscription).sections.find((section) => section.title === title)?.rows;

describe("subscription bulletin", () => {
  it("contains everything needed to issue the contract", () => {
    expect(rowsOf("Souscription")).toEqual(
      expect.arrayContaining([
        ["Référence", "sub-1"],
        ["Produit", "Afri Hemlé"],
        ["Date d'effet", "25/12/2026"],
        ["Fin du délai de carence", "25/03/2027"],
      ]),
    );
    expect(rowsOf("Souscripteur")).toEqual([
      ["Prénom", "Éloïse"],
      ["Nom", "Essai"],
      ["Date de naissance", "12/05/1990"],
      ["Lieu de naissance", "Bafoussam"],
      ["Téléphone", "+237690000002"],
      ["E-mail", "client@example.com"],
      ["Numéro de CNI ou de passeport", "CNI123"],
      ["NIU", "P0123456"],
      ["Adresse", "Rue 12, Akwa, Douala"],
      ["Profession", "Commerçante"],
    ]);
    expect(rowsOf("Personnes assurées")).toEqual([
      [
        "Assuré principal",
        "Éloïse Essai\nDate de naissance : 12/05/1990\nLieu de naissance : Bafoussam",
      ],
      ["Enfant", "Paul Essai\nDate de naissance : 03/02/2010\nLieu de naissance : Bafoussam"],
    ]);
    expect(rowsOf("Bénéficiaires en cas de décès")).toEqual([
      ["Bénéficiaire 1", "Marie Essai\nLien : Mère\nPart : 100 %"],
    ]);
    expect(rowsOf("Paiement")).toEqual([
      ["Prime payée", expect.stringMatching(/^45\s000 FCFA$/)],
      ["Moyen de paiement", "Orange Money"],
      ["Référence Smobilpay", "PTN-9"],
      ["Date du paiement", "25/12/2026 00:30"],
      ["Téléphone qui a payé", "+237690000001"],
    ]);
    expect(bulletinOf().steps).toEqual([
      "Établissez le contrat dans le logiciel interne.",
      "Envoyez-le au client par e-mail, à l'adresse client@example.com, avec les conditions générales.",
    ]);
  });

  it("says so when there is no NIU, no email and no beneficiary", () => {
    const subscription = {
      ...PAID_SUBSCRIPTION,
      customerEmail: null,
      persons: PAID_SUBSCRIPTION.persons.map((person) => ({ ...person, taxId: null })),
      beneficiaries: [],
    };
    expect(rowsOf("Souscripteur", subscription)).toEqual(
      expect.arrayContaining([
        ["E-mail", "non renseigné"],
        ["NIU", "non renseigné"],
      ]),
    );
    expect(rowsOf("Bénéficiaires en cas de décès", subscription)).toEqual([
      ["Aucun bénéficiaire désigné", expect.stringContaining("prévus par la loi")],
    ]);
    expect(bulletinOf(subscription).steps[1]).toContain("par e-mail, avec");
  });

  it("is a real PDF, in the name of AFRILIFE", async () => {
    const pdf = await renderBulletin(bulletinOf());
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const document = JSON.stringify(
      BulletinDocument({ bulletin: bulletinOf(), logo: Buffer.from("logo") }),
    );
    expect(document).toContain(COMPANY.legalName);
    expect(document).toContain("À faire");
  });
});
