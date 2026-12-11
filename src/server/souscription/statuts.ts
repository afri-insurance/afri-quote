/**
 * Machine à états d'une souscription.
 *
 * Une souscription ne peut changer de statut qu'en suivant les règles
 * de TRANSITIONS_AUTORISEES. Toute autre transition est refusée.
 * Ce fichier ne contient que des fonctions pures : aucune base de données,
 * aucun appel réseau.
 */

export const STATUTS_SOUSCRIPTION = [
  "BROUILLON",
  "INFOS_OK",
  "SIGNEE",
  "PAIEMENT_EN_COURS",
  "PAYEE",
  "CONTRAT_EMIS",
  "ANNULEE",
] as const;

export type StatutSouscription = (typeof STATUTS_SOUSCRIPTION)[number];

const TRANSITIONS_AUTORISEES: Readonly<
  Record<StatutSouscription, readonly StatutSouscription[]>
> = {
  BROUILLON: ["INFOS_OK", "ANNULEE"],
  INFOS_OK: ["SIGNEE", "ANNULEE"],
  SIGNEE: ["PAIEMENT_EN_COURS", "ANNULEE"],
  // Paiement échoué ou expiré : retour à SIGNEE pour pouvoir réessayer.
  PAIEMENT_EN_COURS: ["PAYEE", "SIGNEE"],
  // Une souscription payée ne s'annule pas ici : un remboursement
  // suit une procédure à part.
  PAYEE: ["CONTRAT_EMIS"],
  CONTRAT_EMIS: [],
  ANNULEE: [],
};

export class TransitionInterditeError extends Error {
  constructor(
    public readonly de: StatutSouscription,
    public readonly vers: StatutSouscription,
  ) {
    super(`Transition interdite : ${de} -> ${vers}`);
    this.name = "TransitionInterditeError";
  }
}

/** Vérifie qu'une valeur inconnue (base, requête) est un statut existant. */
export function estStatutValide(valeur: unknown): valeur is StatutSouscription {
  return (
    typeof valeur === "string" &&
    (STATUTS_SOUSCRIPTION as readonly string[]).includes(valeur)
  );
}

/** Indique si l'on peut passer du statut `de` au statut `vers`. */
export function peutPasser(
  de: StatutSouscription,
  vers: StatutSouscription,
): boolean {
  return TRANSITIONS_AUTORISEES[de].includes(vers);
}

/** Renvoie `vers` si la transition est autorisée, sinon lève une erreur. */
export function verifierTransition(
  de: StatutSouscription,
  vers: StatutSouscription,
): StatutSouscription {
  if (!peutPasser(de, vers)) {
    throw new TransitionInterditeError(de, vers);
  }
  return vers;
}