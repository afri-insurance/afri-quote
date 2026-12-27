import "server-only";

import nodemailer from "nodemailer";

export interface AuthEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Sends an account email. Throws if it is not sent.
 *
 * On a developer's computer without a mailbox, the text is written in the
 * terminal instead, so that the links can be tested. In any other
 * environment the links are never written anywhere.
 */
export async function sendAuthEmail(email: AuthEmail): Promise<void> {
  if (process.env.NODE_ENV === "development" && !process.env.EMAIL_SERVER_USER) {
    console.info(`[DEV ONLY] Email not sent: ${email.subject}\n${email.text}`);
    return;
  }
  await nodemailer
    .createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: process.env.EMAIL_SERVER_USER,
        pass: process.env.EMAIL_SERVER_PASSWORD,
      },
    })
    .sendMail({ from: process.env.EMAIL_FROM, ...email });
}
