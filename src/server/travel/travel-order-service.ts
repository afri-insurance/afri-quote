import "server-only";

import { smobilpayService } from "@/services/smobilpay.service";

import { prismaTravelOrderProcessStore } from "./prisma-travel-order-process-store";
import type { ProcessTravelOrderDependencies } from "./process-travel-order";
import { findTravelTransactions } from "./smobilpay-payment-lookup";
import { issueTravelContract } from "./travel-insurer";
import { sendTravelContractEmail, sendTravelTeamAlert } from "./travel-mailer";

/** The real database, Smobilpay, insurer and mailbox. */
export const travelOrderDependencies: ProcessTravelOrderDependencies = {
  store: prismaTravelOrderProcessStore,
  findTransactions: (order) =>
    findTravelTransactions(
      { verifyTx: smobilpayService.verifyTx, log: (message) => console.warn(message) },
      order,
    ),
  issueContract: issueTravelContract,
  sendContractEmail: sendTravelContractEmail,
  sendTeamAlert: sendTravelTeamAlert,
  now: () => new Date(),
  logError: (message) => console.error(message),
};
