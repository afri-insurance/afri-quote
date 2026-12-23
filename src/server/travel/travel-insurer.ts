import "server-only";

import axios from "axios";

import { extractTravelPolicyId } from "@/lib/travel/policy-response";
import { travelService } from "@/services/travel.service";
import type { ISubscribePolicyRequestBody } from "@/types/travel";

import type { IssueContractResult } from "./process-travel-order";

/**
 * Asks the insurer to create the contract. The request is the same as before:
 * only the caller changed (our server instead of the customer's page).
 */
export async function issueTravelContract(
  request: ISubscribePolicyRequestBody,
): Promise<IssueContractResult> {
  try {
    const response = await travelService.subscribePolicy(request);
    return { kind: "ISSUED", policyId: extractTravelPolicyId(response) };
  } catch (error) {
    return { kind: isClearRefusal(error) ? "REFUSED" : "UNKNOWN" };
  }
}

/** True when the insurer answered that the request itself is not accepted. */
function isClearRefusal(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  const status = axios.isAxiosError(cause) ? cause.response?.status : undefined;
  return status != null && status >= 400 && status < 500 && status !== 408;
}
