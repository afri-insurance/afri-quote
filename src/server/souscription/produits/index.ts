import { HEMLE } from "./hemle";
import type { ConfigurationProduit } from "./types";

/** Liste de tous les produits connus pour la souscription en ligne. */
const PRODUITS: readonly ConfigurationProduit[] = [HEMLE];

/**
 * Renvoie la fiche d'un produit à partir de son identifiant,
 * ou null si l'identifiant est inconnu.
 */
export function obtenirProduit(id: unknown): ConfigurationProduit | null {
  if (typeof id !== "string") {
    return null;
  }
  return PRODUITS.find((produit) => produit.id === id) ?? null;
}

/** Renvoie la fiche du produit seulement si sa souscription est ouverte. */
export function obtenirProduitSouscriptible(
  id: unknown,
): ConfigurationProduit | null {
  const produit = obtenirProduit(id);
  return produit?.souscriptionEnLigne ? produit : null;
}