import "server-only";

import nodemailer from "nodemailer";

import { getSubscriptionAlertEmail } from "@/lib/env/server";

import { prismaPaymentRecoveryStore } from "./prisma-payment-recovery-store";
import { prismaPaymentCheckStore } from "./prisma-payment-store";
import type { AdvancePaymentDependencies, NotifyPaymentDependencies } from "./process-payment";
import { sendReviewAlert } from "./review-alert";
import { verifyWithSmobilpay } from "./smobilpay-verifier";

/** Same mail account as the other emails of the website. */
async function sendMail(email: { to: string; subject: string; text: string }): Promise<void> {
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: process.env.EMAIL_SERVER_USER,
      pass: process.env.EMAIL_SERVER_PASSWORD,
    },
  });
  await transport.sendMail({ from: process.env.EMAIL_FROM, ...email });
}

/** The real database, Smobilpay and mailbox. */
export const paymentRecoveryDependencies: AdvancePaymentDependencies &
  NotifyPaymentDependencies = {
  store: prismaPaymentCheckStore,
  recoveryStore: prismaPaymentRecoveryStore,
  verify: verifyWithSmobilpay,
  now: () => new Date(),
  sendTeamAlert: (payment) =>
    sendReviewAlert(
      {
        to: getSubscriptionAlertEmail(),
        sendMail,
        log: (message) => console.warn(message),
      },
      payment,
    ),
  logError: (message) => console.error(message),
};
