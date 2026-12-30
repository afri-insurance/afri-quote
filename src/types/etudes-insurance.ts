export interface EtudesInsuranceProductData {
  document_info: {
    titre: string;
    compagnie: string;
    devise: string;
  };
  /** Fixed yearly annuity paid to the child (FCFA) */
  rente_annuelle: number;
  description: string;
}

export interface EtudesQuoteFormInput {
  /** Age of the policyholder (parent or guardian) at subscription */
  age: number;
  /** Number of years the contributions are paid */
  duree_paiement: number;
  /** Number of years the annuity is paid to the child */
  duree_service: number;
  /** Yearly annuity in FCFA. Without it: the one of the rate table. */
  rente_annuelle?: number;
}

export interface EtudesQuoteBreakdown extends EtudesQuoteFormInput {
  rente_annuelle: number;
  cotisation_mensuelle: number;
}

export interface EtudesQuoteResult {
  productName: string;
  devise: string;
  breakdown: EtudesQuoteBreakdown;
}

export type EtudesQuoteErrorCode =
  | "INVALID_AGE"
  | "INVALID_DUREE_PAIEMENT"
  | "INVALID_DUREE_SERVICE"
  | "INVALID_RENTE";

export interface EtudesQuoteError {
  code: EtudesQuoteErrorCode;
  /** Text shown to the customer */
  message: string;
}

export type EtudesQuoteCalculation =
  | { ok: true; quote: EtudesQuoteResult }
  | { ok: false; error: EtudesQuoteError };

export interface EtudesQuoteSession {
  form: EtudesQuoteFormInput;
  quote: EtudesQuoteResult;
}
