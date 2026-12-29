import {
  ETUDES_QUOTE_WIZARD_STEP_CODE_FORM,
  URL_PARAM_ETUDES_AGE,
  URL_PARAM_ETUDES_DUREE_PAIEMENT,
  URL_PARAM_ETUDES_DUREE_SERVICE,
  URL_PARAM_STEP,
} from "@/lib/constants/constant";
import { calculateEtudesQuote } from "@/lib/etudes/calculate-etudes-quote";
import type {
  EtudesQuoteError,
  EtudesQuoteFormInput,
  EtudesQuoteSession,
} from "@/types/etudes-insurance";

/** Returns null while the three answers are not all in the URL. */
export function parseEtudesQuoteFormFromSearchParams(
  sp: URLSearchParams,
): EtudesQuoteFormInput | null {
  const ageRaw = sp.get(URL_PARAM_ETUDES_AGE);
  const dureePaiementRaw = sp.get(URL_PARAM_ETUDES_DUREE_PAIEMENT);
  const dureeServiceRaw = sp.get(URL_PARAM_ETUDES_DUREE_SERVICE);

  if (!ageRaw || !dureePaiementRaw || !dureeServiceRaw) return null;

  // Wrong values are kept as they are: the calculation explains what is wrong.
  return {
    age: Number(ageRaw),
    duree_paiement: Number(dureePaiementRaw),
    duree_service: Number(dureeServiceRaw),
  };
}

export function parseEtudesQuoteSessionFromSearchParams(sp: URLSearchParams): {
  session: EtudesQuoteSession | null;
  error: EtudesQuoteError | null;
} {
  const form = parseEtudesQuoteFormFromSearchParams(sp);
  if (!form) return { session: null, error: null };
  const result = calculateEtudesQuote(form);
  if (!result.ok) return { session: null, error: result.error };
  return { session: { form, quote: result.quote }, error: null };
}

export function buildEtudesQuoteWizardSearchParams(opts: {
  stepCode: string;
  form: EtudesQuoteFormInput;
}): URLSearchParams {
  const sp = new URLSearchParams();
  sp.set(URL_PARAM_STEP, opts.stepCode);
  sp.set(URL_PARAM_ETUDES_AGE, String(opts.form.age));
  sp.set(URL_PARAM_ETUDES_DUREE_PAIEMENT, String(opts.form.duree_paiement));
  sp.set(URL_PARAM_ETUDES_DUREE_SERVICE, String(opts.form.duree_service));
  return sp;
}

export function defaultEtudesQuoteWizardSearchParams(): URLSearchParams {
  const sp = new URLSearchParams();
  sp.set(URL_PARAM_STEP, ETUDES_QUOTE_WIZARD_STEP_CODE_FORM);
  return sp;
}
