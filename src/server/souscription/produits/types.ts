/**
 * Description d'un produit pour la souscription en ligne.
 *
 * Chaque produit a sa fiche de configuration (un fichier par produit).
 * Le reste du code lit ces fiches au lieu d'écrire les règles en dur.
 */

/** Société du groupe qui porte le produit (Mercure Vie ou Non-Vie). */
export type Societe = "AFRILIFE" | "AFRI_INSURANCE";

/** Rôle d'une personne dans le contrat. */
export type RoleAssure = "SOUSCRIPTEUR" | "CONJOINT" | "PARENT" | "ENFANT";

/** Âges autorisés à la souscription, bornes incluses. */
export interface TrancheAge {
  min: number;
  max: number;
}

export interface ConfigurationProduit {
  /** Identifiant technique, en minuscules, sans espace. */
  id: string;
  /** Nom affiché aux clients. */
  nom: string;
  societe: Societe;
  /**
   * Interrupteur de sécurité : tant qu'il vaut false, aucune souscription
   * ne peut être démarrée pour ce produit.
   */
  souscriptionEnLigne: boolean;
  /** Âges autorisés, par rôle. Un rôle absent n'est pas accepté. */
  reglesAge: Partial<Record<RoleAssure, TrancheAge>>;
  /** Nombre maximum d'enfants assurés (0 si le produit n'en prévoit pas). */
  enfantsMaximum: number;
  /** Version des conditions générales en vigueur, null si non fournies. */
  versionConditionsGenerales: string | null;
  /** Points à confirmer par la DCCM avant la mise en ligne. */
  aConfirmer: readonly string[];
}