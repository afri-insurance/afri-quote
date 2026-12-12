import { describe, expect, it } from "vitest";

import {
  obtenirProduit,
  obtenirProduitSouscriptible,
} from "@/server/souscription/produits";

describe("fiches de configuration des produits", () => {
  it("trouve Afri Hemlé par son identifiant", () => {
    const hemle = obtenirProduit("hemle");

    expect(hemle?.nom).toBe("Afri Hemlé");
    expect(hemle?.societe).toBe("AFRILIFE");
  });

  it("reprend les âges de la fiche commerciale Hemlé", () => {
    const regles = obtenirProduit("hemle")?.reglesAge;

    expect(regles?.SOUSCRIPTEUR).toEqual({ min: 18, max: 64 });
    expect(regles?.PARENT?.max).toBe(70);
    expect(regles?.ENFANT).toEqual({ min: 12, max: 25 });
  });

  it("refuse un identifiant inconnu ou invalide", () => {
    expect(obtenirProduit("produit-invente")).toBeNull();
    expect(obtenirProduit("HEMLE")).toBeNull();
    expect(obtenirProduit(42)).toBeNull();
    expect(obtenirProduit(undefined)).toBeNull();
  });

  it("bloque la souscription tant que l'interrupteur est fermé", () => {
    expect(obtenirProduit("hemle")?.souscriptionEnLigne).toBe(false);
    expect(obtenirProduitSouscriptible("hemle")).toBeNull();
  });
});