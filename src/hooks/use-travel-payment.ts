"use client";

import { useMutation, useQuery } from "@tanstack/react-query";

import {
  getTravelPaymentProgressAction,
  startTravelPaymentAction,
} from "@/actions/travel-payment.actions";
import type { StartTravelPaymentInput } from "@/server/travel/start-travel-payment";

const CHECK_INTERVAL_MS = 5000;

export function useStartTravelPayment() {
  return useMutation({
    mutationFn: (input: StartTravelPaymentInput) => startTravelPaymentAction(input),
  });
}

/**
 * Follows the customer's order for one offer. The first check also finds an
 * order made before the page was reloaded. Stops when the order is finished.
 */
export function useTravelPaymentProgress(productIndex: number, enabled: boolean) {
  const query = useQuery({
    queryKey: ["travelPaymentProgress", productIndex] as const,
    enabled,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (current) => {
      const result = current.state.data;
      if (result?.ok && result.data == null) return false;
      const state = result?.data?.state;
      return state === "FAILED" || state === "REVIEW" || state === "DONE"
        ? false
        : CHECK_INTERVAL_MS;
    },
    queryFn: () => getTravelPaymentProgressAction(productIndex),
  });

  return {
    progress: query.data?.ok ? query.data.data : null,
    /** True until we know whether an order already exists. */
    isFirstCheck: enabled && !query.data?.ok,
    refetch: query.refetch,
  };
}
