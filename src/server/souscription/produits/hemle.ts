import type { ConfigurationProduit } from "./types";

/**
 * Afri Hemlé.
 * Sources : fiche commerciale AFRI HEMLE et fiche « version finale et unique ».
 */
export const HEMLE: ConfigurationProduit = {
  id: "hemle",
  nom: "Afri Hemlé",
  societe: "AFRILIFE",
  souscriptionEnLigne: false,
  reglesAge: {
    SOUSCRIPTEUR: { min: 18, max: 64 },
    CONJOINT: { min: 18, max: 64 },
    PARENT: { min: 18, max: 70 },
    ENFANT: { min: 12, max: 25 },
  },
  enfantsMaximum: 6,
  versionConditionsGenerales: null,
  aConfirmer: [
    "Nombre maximum d'enfants (6 est une valeur provisoire)",
    "Âge minimum du conjoint et du parent (18 est une valeur provisoire)",
    "Bénéficiaires : nombre maximum, parts en pourcentage, informations à collecter",
    "Date de prise d'effet du contrat",
    "Conditions générales à fournir",
  ],
};