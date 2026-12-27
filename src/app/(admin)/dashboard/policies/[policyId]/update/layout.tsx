import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { POLICY_SELF_SERVICE_ENABLED } from "@/server/travel/policy-self-service";

/** Sends the customer to the detail page while online changes are closed. */
export default async function UpdatePolicyLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ policyId: string }>;
}) {
  if (!POLICY_SELF_SERVICE_ENABLED) {
    const { policyId } = await params;
    // The parameter may arrive already encoded: decoding first avoids doing it twice.
    redirect(`/dashboard/policies/${encodeURIComponent(decodeURIComponent(policyId))}`);
  }
  return children;
}
