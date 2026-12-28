

export const SAFETY_BUFFER_MS = 60_000;

/* TRIP CATEGORIES - valeurs API + codes URL courts */

export const TRIP_PRODUCT_CATEGORY_STANDARD = "Standard";
export const TRIP_PRODUCT_CATEGORY_STUDENT = "Etudiant";
export const TRIP_PRODUCT_CATEGORY_PILGRIMAGE = "Pèlerinage";

/** Codes URL pour chaque option du select « Catégorie de produit ». */
export const TRIP_PRODUCT_CATEGORY_CODE_STANDARD = "std";
export const TRIP_PRODUCT_CATEGORY_CODE_STUDENT = "etu";
export const TRIP_PRODUCT_CATEGORY_CODE_PILGRIMAGE = "pel";

export const TRIP_PRODUCT_CATEGORY_OPTIONS = [
  {
    label: "Standard",
    value: TRIP_PRODUCT_CATEGORY_STANDARD,
    code: TRIP_PRODUCT_CATEGORY_CODE_STANDARD,
  },
  {
    label: "Etudiant",
    value: TRIP_PRODUCT_CATEGORY_STUDENT,
    code: TRIP_PRODUCT_CATEGORY_CODE_STUDENT,
  },
  {
    label: "Pèlerinage",
    value: TRIP_PRODUCT_CATEGORY_PILGRIMAGE,
    code: TRIP_PRODUCT_CATEGORY_CODE_PILGRIMAGE,
  },
] as const;

/** Codes URL pour le module produit (barre latérale). */
export const QUOTE_PRODUCT_CODE_TRAVEL = "voyage";
export const QUOTE_PRODUCT_CODE_HOME = "habitation";
export const QUOTE_PRODUCT_CODE_AUTO = "auto";
export const QUOTE_PRODUCT_CODE_PET = "animaux";
export const QUOTE_PRODUCT_CODE_HEALTH = "sante";
export const QUOTE_PRODUCT_CODE_PREVOYANCE = "prevoyance";
export const QUOTE_PRODUCT_CODE_ETUDES = "etudes";
export const QUOTE_PRODUCT_CODE_ACCIDENTS = "accidents";
export const QUOTE_PRODUCT_CODE_HELEP = "helep";
export const QUOTE_PRODUCT_CODE_HEMLE = "hemle";

/* POLICY TYPES (source de vérité DB) */
export const POLICY_TYPE_TRAVEL = "travel";
export const POLICY_TYPE_HOME = "home";
export const POLICY_TYPE_AUTO = "auto";
export const POLICY_TYPE_PET = "pet";
export const POLICY_TYPE_ETUDES = "etudes";
export const POLICY_TYPE_ACCIDENTS = "accidents";
export const POLICY_TYPE_HELEP = "helep";

export const POLICY_TYPE_VALUES = [
  POLICY_TYPE_TRAVEL,
  POLICY_TYPE_HOME,
  POLICY_TYPE_AUTO,
  POLICY_TYPE_PET,
] as const;

export type PolicyType = (typeof POLICY_TYPE_VALUES)[number];

/** Codes URL pour chaque étape du wizard devis voyage. */
export const QUOTE_WIZARD_STEP_CODE_TRIP = "voyage";
/** @deprecated Alias historique - étape 0 (détails du voyage) */
export const QUOTE_WIZARD_STEP_CODE_FORM = QUOTE_WIZARD_STEP_CODE_TRIP;
export const QUOTE_WIZARD_STEP_CODE_TRAVELER = "voyageur";
export const QUOTE_WIZARD_STEP_CODE_QUOTE = "devis";
export const QUOTE_WIZARD_STEP_CODE_DETAILS = "details";
export const QUOTE_WIZARD_STEP_CODE_RECAP = "recap";
export const QUOTE_WIZARD_STEP_CODE_PAYMENT = "paiement";

/** Codes URL pour le wizard devis automobile. */
export const AUTO_QUOTE_WIZARD_STEP_CODE_FORM = "cotation";
export const AUTO_QUOTE_WIZARD_STEP_CODE_RECAP = "recap-auto";
export const AUTO_QUOTE_WIZARD_STEP_CODE_DEVIS = "devis-auto";

/** Codes URL pour le wizard devis multirisque habitation. */
export const MRH_QUOTE_WIZARD_STEP_CODE_FORM = "cotation-mrh";
export const MRH_QUOTE_WIZARD_STEP_CODE_RECAP = "recap-mrh";
export const MRH_QUOTE_WIZARD_STEP_CODE_DEVIS = "devis-mrh";

/** Codes URL pour le wizard devis assurance santé. */
export const HEALTH_QUOTE_WIZARD_STEP_CODE_FORM = "cotation-sante";
export const HEALTH_QUOTE_WIZARD_STEP_CODE_RECAP = "recap-sante";
export const HEALTH_QUOTE_WIZARD_STEP_CODE_DEVIS = "devis-sante";

/** Codes URL pour le wizard devis prévoyance individuelle. */
export const PREVOYANCE_QUOTE_WIZARD_STEP_CODE_FORM = "cotation-prev";
export const PREVOYANCE_QUOTE_WIZARD_STEP_CODE_RECAP = "recap-prev";
export const PREVOYANCE_QUOTE_WIZARD_STEP_CODE_DEVIS = "devis-prev";

/** Codes URL pour le wizard devis Afrikids Etudes (Rente Éducation). */
export const ETUDES_QUOTE_WIZARD_STEP_CODE_FORM = "cotation-etudes";
export const ETUDES_QUOTE_WIZARD_STEP_CODE_RECAP = "recap-etudes";
export const ETUDES_QUOTE_WIZARD_STEP_CODE_DEVIS = "devis-etudes";

/** Codes URL pour le wizard devis Individuelle Accidents. */
export const ACCIDENTS_QUOTE_WIZARD_STEP_CODE_FORM = "cotation-accidents";
export const ACCIDENTS_QUOTE_WIZARD_STEP_CODE_RECAP = "recap-accidents";
export const ACCIDENTS_QUOTE_WIZARD_STEP_CODE_DEVIS = "devis-accidents";

/** Codes URL pour le wizard devis Afri Helep (Protection Tontines). */
export const HELEP_QUOTE_WIZARD_STEP_CODE_FORM = "cotation-helep";
export const HELEP_QUOTE_WIZARD_STEP_CODE_RECAP = "recap-helep";
export const HELEP_QUOTE_WIZARD_STEP_CODE_DEVIS = "devis-helep";

/** Codes URL pour le wizard devis Afri Hemle (Capital garanti / Assuré). */
export const HEMLE_QUOTE_WIZARD_STEP_CODE_FORM = "cotation-hemle";
export const HEMLE_QUOTE_WIZARD_STEP_CODE_RECAP = "recap-hemle";
export const HEMLE_QUOTE_WIZARD_STEP_CODE_DEVIS = "devis-hemle";

/** Clés des query params pour le parcours devis (URL courte/lisible). */
export const URL_PARAM_PRODUCT = "p";
export const URL_PARAM_STEP = "e";
export const URL_PARAM_PLAN_NAME = "pln";
export const URL_PARAM_PLAN_PRICE = "prc";
export const URL_PARAM_PRODUCT_INDEX = "pidx";
export const URL_PARAM_QUOTE_CODE = "qcd";
export const URL_PARAM_QUOTE_ID = "qid";
export const URL_PARAM_CURRENCY = "cur";
export const URL_PARAM_COUNTRY = "cty";
export const URL_PARAM_LANGUAGE = "lng";
export const URL_PARAM_CATEGORY = "cat";
export const URL_PARAM_DEST = "dst";
export const URL_PARAM_DEST_COUNTRY = "dstc";
export const URL_PARAM_DEPART = "dep";
export const URL_PARAM_RETURN = "ret";
export const URL_PARAM_ADULTS = "adv";
export const URL_PARAM_AGE = "age";

/** Query params du parcours devis automobile. */
export const URL_PARAM_AUTO_ZONE = "az";
export const URL_PARAM_AUTO_CATEGORY = "acat";
export const URL_PARAM_AUTO_DURATION = "adur";
export const URL_PARAM_AUTO_FUEL = "afuel";
export const URL_PARAM_AUTO_POWER = "apwr";
export const URL_PARAM_AUTO_POWER_LABEL = "apwl";
export const URL_PARAM_AUTO_MOTO = "amoto";

/** Query params du parcours devis multirisque habitation. */
export const URL_PARAM_MRH_PROFIL = "mprof";
export const URL_PARAM_MRH_TARIF = "mtar";

/** Query params du parcours devis assurance santé. */
export const URL_PARAM_HEALTH_PLAN = "hpln";
export const URL_PARAM_HEALTH_ADULTS = "hadv";
export const URL_PARAM_HEALTH_CHILDREN = "henf";

/** Query params du parcours devis prévoyance individuelle. */
export const URL_PARAM_PREVOYANCE_AGE = "pvage";
export const URL_PARAM_PREVOYANCE_DURATION = "pvdur";
export const URL_PARAM_PREVOYANCE_CAPITAL = "pvcap";

/** Query params du parcours devis Afrikids Etudes. */
export const URL_PARAM_ETUDES_AGE = "etage";
export const URL_PARAM_ETUDES_DUREE_PAIEMENT = "etpaie";
export const URL_PARAM_ETUDES_DUREE_SERVICE = "etduree";

/** Query params du parcours devis Individuelle Accidents. */
export const URL_PARAM_ACCIDENTS_CLASSE = "acls";
export const URL_PARAM_ACCIDENTS_CAPITAL_DECES = "acd";
export const URL_PARAM_ACCIDENTS_CAPITAL_IPT = "acipt";
export const URL_PARAM_ACCIDENTS_DUREE = "adur";
export const URL_PARAM_ACCIDENTS_MOTO = "amoto";
export const URL_PARAM_ACCIDENTS_AGE = "aage";

/** Query params du parcours devis Afri Helep. */
export const URL_PARAM_HELEP_FORMULE = "hform";

/** Query params du parcours devis Afri Hemle. */
export const URL_PARAM_HEMLE_FORMULE = "hlform";
export const URL_PARAM_HEMLE_OPTION = "hlopt";
export const URL_PARAM_HEMLE_ENFANT = "hlenf";

/** Liens des logos Afri Insurance (1) et Afrilife (2). */
export const AFRI_INSURANCE_LOGO_HREF = "/";
export const AFRILIFE_LOGO_HREF = "https://afri-insurance.com/afrilife/";

/* PLAN TYPES */
export const PLAN_TYPE_STANDARD = "standard";
export const PLAN_TYPE_PREMIUM = "premium";
export const PLAN_TYPE_ELITE = "elite";

/** Codes URL pour les types de plan affichés (usage futur / cohérence). */
export const PLAN_TYPE_CODE_STANDARD = "std-plan";
export const PLAN_TYPE_CODE_PREMIUM = "prm-plan";
export const PLAN_TYPE_CODE_ELITE = "elt-plan";

export const PLAN_TYPES_OPTIONS = [
  {
    label: "Standard",
    value: PLAN_TYPE_STANDARD,
    code: PLAN_TYPE_CODE_STANDARD,
  },
  {
    label: "Premium",
    value: PLAN_TYPE_PREMIUM,
    code: PLAN_TYPE_CODE_PREMIUM,
  },
  {
    label: "Elite",
    value: PLAN_TYPE_ELITE,
    code: PLAN_TYPE_CODE_ELITE,
  },
];

/* TIME */
export const DAY_IN_MS = 24 * 60 * 60 * 1000;

export const PLANS_TTL_MS = 10 * 60 * 1000; // 10 minutes
