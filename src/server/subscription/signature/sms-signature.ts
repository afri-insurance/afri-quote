/**
 * Asks for an SMS code before signing.
 * Off for now: the customer signs with one click ("simple" signature) and the
 * same proof is saved. The SMS code is kept: turning this back on is enough to
 * ask for it again. The server reads it too, so the browser cannot skip the code.
 */
export const SMS_SIGNATURE_ENABLED: boolean = false;
