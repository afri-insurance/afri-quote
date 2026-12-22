/** What the payment page knows about the customer's order. */
export type TravelPaymentProgress =
  | { orderId: string; state: "WAITING_PAYMENT" }
  | { orderId: string; state: "CREATING_CONTRACT" }
  | { orderId: string; state: "FAILED"; message: string }
  /** A person of the team is checking the order. */
  | { orderId: string; state: "REVIEW" }
  | { orderId: string; state: "DONE"; policyId: string | null };
