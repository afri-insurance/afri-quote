import { ETUDE_ENFANT_RENTE_REFERENCE } from "@/lib/etudes/etude-enfant-bareme";
import type { EtudesInsuranceProductData } from "@/types/etudes-insurance";

/**
 * Product data of Afrikids Etudes (education annuity).
 * The rates are not here: they come from ETUDE_ENFANT_BAREME, which is only
 * valid for the fixed annuity below.
 */
export const ETUDES_INSURANCE_PRODUCT_DATA: EtudesInsuranceProductData = {
  document_info: {
    titre: "Afrikids Etudes – Rente Éducation",
    compagnie: "AFRILIFE Insurance",
    devise: "FCFA",
  },
  rente_annuelle: ETUDE_ENFANT_RENTE_REFERENCE,
  description:
    "Le produit Afrikids Etudes garantit le versement d'une rente annuelle pendant la durée choisie, qui servira au paiement des frais de scolarité ainsi que les fournitures scolaires de l'enfant en cas de Décès ou Invalidité Absolue et Définitive (IAD) de son parent ou tuteur.",
};
