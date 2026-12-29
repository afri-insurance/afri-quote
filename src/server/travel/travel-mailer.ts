import "server-only";

import nodemailer from "nodemailer";

import { POLICY_TYPE_TRAVEL } from "@/lib/constants/constant";
import { prisma } from "@/lib/prisma";
import { fetchPolicyContractEmailAttachments } from "@/lib/travel/fetch-policy-contract-for-email";
import { findAccount } from "@/server/auth/find-account";
import { createPasswordLink } from "@/server/auth/password-link";

import type { TravelOrderRecord } from "./process-travel-order";
import { buildContractEmail, buildTeamAlert } from "./travel-emails";

const LOGIN_LINK_VALIDITY_MS = 24 * 60 * 60 * 1000;

function createTransport() {
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: process.env.EMAIL_SERVER_USER,
      pass: process.env.EMAIL_SERVER_PASSWORD,
    },
  });
}

/**
 * Adds the contract to the customer's account (created if needed), then sends
 * it by email with a sign-in link. Throws if the email is not sent.
 */
export async function sendTravelContractEmail(order: TravelOrderRecord): Promise<void> {
  const holder = order.subscriptionRequest.policy_holder[0];
  const traveler = order.subscriptionRequest.beneficiaries[0];
  const policyId = order.externalPolicyId;
  if (!holder || !policyId) {
    throw new Error("The order has no policy holder or no contract.");
  }
  const email = holder.email.trim().toLowerCase();

  await saveInCustomerAccount(order, policyId, {
    email,
    firstName: holder.first_name,
    lastName: holder.last_name,
    phone: traveler?.phone_number ?? order.paymentPhone,
  });
  const loginLink = await createLoginLink(email);
  const attachments = await fetchPolicyContractEmailAttachments(policyId, email);

  await createTransport().sendMail({
    from: process.env.EMAIL_FROM,
    to: email,
    ...buildContractEmail({
      firstName: holder.first_name,
      loginLink,
      hasAttachment: attachments.length > 0,
    }),
    attachments,
  });
}

/** Warns the team about an order that needs a person. Throws if not sent. */
export async function sendTravelTeamAlert(
  order: TravelOrderRecord,
  reason: string,
): Promise<void> {
  const to = process.env.TRAVEL_ALERT_EMAIL?.trim() || process.env.EMAIL_SERVER_USER;
  if (!to) {
    throw new Error("No address for the team alerts.");
  }
  await createTransport().sendMail({
    from: process.env.EMAIL_FROM,
    to,
    ...buildTeamAlert(order, reason),
  });
}

/** Safe to call again: the contract is added only once. */
async function saveInCustomerAccount(
  order: TravelOrderRecord,
  externalPolicyId: string,
  customer: { email: string; firstName: string; lastName: string; phone: string },
): Promise<void> {
  const { email, ...details } = customer;
  const user = await prisma.user.upsert({
    where: { email },
    update: details,
    create: { email, ...details, isGuest: true },
    select: { id: true },
  });
  const saved = await prisma.policy.findFirst({
    where: { externalPolicyId },
    select: { id: true },
  });
  if (!saved) {
    await prisma.policy.create({
      data: {
        userId: user.id,
        externalPolicyId,
        policyType: POLICY_TYPE_TRAVEL,
        planCategory: order.planName,
        destination: order.destination,
      },
    });
  }
}

/** Link to the customer space. A new customer first chooses a password. */
async function createLoginLink(email: string): Promise<string> {
  const account = await findAccount(email);
  if (account?.canSignIn) {
    return `${process.env.NEXTAUTH_URL ?? "http://localhost:3000"}/dashboard`;
  }
  return createPasswordLink(email, { validityMs: LOGIN_LINK_VALIDITY_MS });
}
