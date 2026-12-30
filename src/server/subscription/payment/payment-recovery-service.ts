import "server-only";

import { getSubscriptionAlertEmail } from "@/lib/env/server";
import { sendMail } from "@/server/email/send-mail";
import { describeError } from "@/server/travel/describe-error";

import { BULLETIN_FILENAME, renderBulletin } from "../bulletin/render-bulletin";
import {
  GENERAL_TERMS_FILENAME,
  readGeneralTerms,
} from "../general-terms/read-general-terms";
import { getProduct } from "../products";
import { findPaidSubscriptionByPayment } from "../receipt/prisma-receipt-store";
import { readLogo, RECEIPT_FILENAME, renderReceipt } from "../receipt/render-receipt";
import {
  type ConfirmationDependencies,
  sendCustomerConfirmation,
  sendStaffNotification,
} from "./confirmation-emails";
import {
  findPaymentIdToNotify,
  prismaPaymentRecoveryStore,
} from "./prisma-payment-recovery-store";
import { prismaPaymentCheckStore } from "./prisma-payment-store";
import {
  type AdvancePaymentDependencies,
  type NotifyPaymentDependencies,
  notifySubscriptionPayment,
} from "./process-payment";
import { sendReviewAlert } from "./review-alert";
import { verifyWithSmobilpay } from "./smobilpay-verifier";

const log = (message: string) => console.warn(message);

const confirmationDependencies: ConfirmationDependencies = {
  findPaidSubscription: findPaidSubscriptionByPayment,
  attachReceipt: async (receipt) => ({
    filename: RECEIPT_FILENAME,
    content: await renderReceipt(receipt),
    contentType: "application/pdf",
  }),
  attachGeneralTerms: async ({ productId, generalTermsVersion }) => {
    // The first signatures did not save the version: the current one is sent.
    const version = generalTermsVersion ?? getProduct(productId)?.generalTermsVersion;
    const content = version ? await readGeneralTerms(version) : null;
    if (!content) {
      throw new Error("The general terms of the subscription are missing.");
    }
    return { filename: GENERAL_TERMS_FILENAME, content, contentType: "application/pdf" };
  },
  readLogo,
  sendMail,
  log,
};

/** The real database, Smobilpay and mailbox. */
export const paymentRecoveryDependencies: AdvancePaymentDependencies &
  NotifyPaymentDependencies = {
  store: prismaPaymentCheckStore,
  recoveryStore: prismaPaymentRecoveryStore,
  verify: verifyWithSmobilpay,
  now: () => new Date(),
  sendTeamAlert: (payment) =>
    sendReviewAlert({ to: getSubscriptionAlertEmail(), sendMail, log }, payment),
  sendCustomerConfirmation: (payment) =>
    sendCustomerConfirmation(confirmationDependencies, payment.paymentId),
  sendStaffNotification: (payment) =>
    sendStaffNotification(
      {
        ...confirmationDependencies,
        staffEmail: getSubscriptionAlertEmail(),
        attachBulletin: async (bulletin) => ({
          filename: BULLETIN_FILENAME,
          content: await renderBulletin(bulletin),
          contentType: "application/pdf",
        }),
      },
      payment.paymentId,
    ),
  describeError,
  logError: (message) => console.error(message),
};

/**
 * Sends the emails after the customer's page checked a payment. The caller has
 * already checked that the subscription belongs to the customer. Never throws:
 * what is not sent here is sent by the recovery job.
 */
export async function notifyCheckedSubscription(subscriptionId: string): Promise<void> {
  try {
    const paymentId = await findPaymentIdToNotify(subscriptionId);
    if (paymentId) {
      await notifySubscriptionPayment(paymentRecoveryDependencies, paymentId);
    }
  } catch (error) {
    console.error(
      `[subscription] The emails of a checked payment were not sent. ${describeError(error)}`,
    );
  }
}
