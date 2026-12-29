export interface SendSmsDependencies {
  /** Value of NODE_ENV. */
  environment: string | undefined;
  /** Writes a line in the server terminal. */
  log: (message: string) => void;
}

/**
 * Sends an SMS.
 *
 * No SMS provider is connected yet. On a developer's computer only
 * (NODE_ENV = "development"), the SMS is written in the terminal so the
 * signature can be tested. In any other environment it fails on purpose:
 * a signature code must never be shown anywhere but on the customer's phone.
 */
export async function sendSms(
  sms: { to: string; text: string },
  dependencies: SendSmsDependencies,
): Promise<void> {
  if (dependencies.environment === "development") {
    dependencies.log(`[DEV ONLY] SMS to ${sms.to}:\n${sms.text}`);
    return;
  }
  throw new Error("No SMS provider configured");
}