import { describe, expect, it } from "vitest";

import {
  STATUTS_SOUSCRIPTION,
  TransitionInterditeError,
  estStatutValide,
  peutPasser,
  verifierTransition,
} from "@/server/souscription/statuts";

describe("machine à états de la souscription", () => {
  it("autorise le parcours normal, étape par étape", () => {
    expect(peutPasser("BROUILLON", "INFOS_OK")).toBe(true);
    expect(peutPasser("INFOS_OK", "SIGNEE")).toBe(true);
    expect(peutPasser("SIGNEE", "PAIEMENT_EN_COURS")).toBe(true);
    expect(peutPasser("PAIEMENT_EN_COURS", "PAYEE")).toBe(true);
    expect(peutPasser("PAYEE", "CONTRAT_EMIS")).toBe(true);
  });

  it("interdit d'émettre un contrat sans paiement", () => {
    expect(peutPasser("SIGNEE", "CONTRAT_EMIS")).toBe(false);
    expect(peutPasser("PAIEMENT_EN_COURS", "CONTRAT_EMIS")).toBe(false);
    expect(peutPasser("BROUILLON", "PAYEE")).toBe(false);
  });

  it("interdit de payer sans avoir signé", () => {
    expect(peutPasser("INFOS_OK", "PAIEMENT_EN_COURS")).toBe(false);
  });

  it("permet de réessayer après un paiement échoué", () => {
    expect(peutPasser("PAIEMENT_EN_COURS", "SIGNEE")).toBe(true);
  });

  it("ne permet plus aucun changement après le contrat ou l'annulation", () => {
    for (const statut of STATUTS_SOUSCRIPTION) {
      expect(peutPasser("CONTRAT_EMIS", statut)).toBe(false);
      expect(peutPasser("ANNULEE", statut)).toBe(false);
    }
  });

  it("lève une erreur sur une transition interdite", () => {
    expect(() => verifierTransition("BROUILLON", "CONTRAT_EMIS")).toThrow(
      TransitionInterditeError,
    );
    expect(verifierTransition("BROUILLON", "INFOS_OK")).toBe("INFOS_OK");
  });

  it("reconnaît uniquement les statuts existants", () => {
    expect(estStatutValide("PAYEE")).toBe(true);
    expect(estStatutValide("payee")).toBe(false);
    expect(estStatutValide("STATUT_INVENTE")).toBe(false);
    expect(estStatutValide(42)).toBe(false);
    expect(estStatutValide(undefined)).toBe(false);
  });
});