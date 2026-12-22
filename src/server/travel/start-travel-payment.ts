import {
  readTravelQuoteOffer,
  type TravelQuoteOffer,
} from "@/lib/travel/evo-quote-response";
import { normalizeCameroonPhone } from "@/lib/smobilpay/phone";
import { roundPaymentAmountUp } from "@/lib/smobilpay/payment-amount";
import { subscribePolicyInputSchema } from "@/schemas/travel";
import {
  isPaymentChannel,
  type PaymentChannel,
} from "@/server/subscription/payment/payment-rules";
import type { ISubscribePolicyRequestBody } from "@/types/travel";

/** Size of the database columns for the plan name and the destination. */
const MAX_TEXT_LENGTH = 191;
/** Largest amount the database column can hold. */
const MAX_AMOUNT = 2_147_483_647;
/** Numbers drawn before giving up when they are all already used. */
const MAX_ID_ATTEMPTS = 10;
/** Mobile number that can pay: 237 then 9 digits starting with 6. */
const PAYING_PHONE = /^2376\d{8}$/;

/** An order ready to be saved. */
export interface NewTravelOrder {
  id: string;
  quoteCode: string;
  planName: string;
  destination: string;
  amount: number;
  channel: PaymentChannel;
  paymentPhone: string;
  subscriptionRequest: ISubscribePolicyRequestBody;
}

/** What is sent to the payment provider (Smobilpay). */
export interface TravelCollectRequest {
  /** Our order id (sent as "trid"). */
  reference: string;
  channel: PaymentChannel;
  amount: number;
  paymentPhone: string;
  customerPhone: string;
  customerName: string;
  customerEmail: string;
  customerAddress: string;
}

export type TravelCollectResult =
  /** The payment request reached the customer's phone. */
  | { kind: "SENT"; ptn: string; providerStatus: string }
  /** Failed before anything was sent: nobody can be charged. */
  | { kind: "NOT_SENT" }
  /** No clear answer: the customer may be charged. Check later with our id. */
  | { kind: "UNKNOWN" };

export type CreateOrderResult =
  | "CREATED"
  /** This quote already has an order in progress or paid. */
  | "ALREADY_ORDERED"
  /** Another order already uses this number: draw a new one. */
  | "ID_TAKEN";

export interface TravelOrderStore {
  /** Saves the order. Nothing is saved unless the answer is "CREATED". */
  createOrder(order: NewTravelOrder): Promise<CreateOrderResult>;
  /** Saves the provider's reference of a payment request that was sent. */
  saveProviderReference(orderId: string, ptn: string, providerStatus: string): Promise<void>;
  /** Marks the order PAYMENT_FAILED when nothing was sent, so the customer can try again. */
  cancelUnsentOrder(orderId: string): Promise<void>;
}

export interface StartTravelPaymentDependencies {
  /** The quote saved for this customer, or null if it has expired. */
  getSavedQuote: () => Promise<unknown>;
  store: TravelOrderStore;
  collect: (request: TravelCollectRequest) => Promise<TravelCollectResult>;
  newOrderId: () => string;
  /** Technical message for the server logs. Never contains personal data. */
  logError: (message: string) => void;
}

/** Everything here comes from the browser, so nothing is trusted. */
export interface StartTravelPaymentInput {
  productIndex: unknown;
  /** Price shown on the page: only compared with ours, never charged. */
  displayedAmount: unknown;
  channel: unknown;
  paymentPhone: unknown;
  destination: unknown;
  subscriptionRequest: unknown;
}

export type StartTravelPaymentResult =
  | { ok: true; orderId: string }
  | {
      ok: false;
      error:
        | "INVALID_CHANNEL"
        | "INVALID_PHONE"
        | "INVALID_DATA"
        | "QUOTE_EXPIRED"
        | "PRICE_CHANGED"
        | "ALREADY_ORDERED"
        | "PROVIDER_UNAVAILABLE";
    };

/**
 * Starts the payment of a travel insurance.
 * The order is saved BEFORE the customer is charged: if the database is down,
 * createOrder throws and no payment request is sent.
 * The price always comes from the saved quote, never from the browser.
 */
export async function startTravelPayment(
  dependencies: StartTravelPaymentDependencies,
  input: StartTravelPaymentInput,
): Promise<StartTravelPaymentResult> {
  const { store, collect, logError } = dependencies;

  if (!isPaymentChannel(input.channel)) {
    return { ok: false, error: "INVALID_CHANNEL" };
  }
  const paymentPhone = cleanPayingPhone(input.paymentPhone);
  if (!paymentPhone) {
    return { ok: false, error: "INVALID_PHONE" };
  }
  const destination = cleanDestination(input.destination);
  const request = subscribePolicyInputSchema.safeParse(input.subscriptionRequest);
  if (!destination || !request.success) {
    return { ok: false, error: "INVALID_DATA" };
  }

  const offer = await findOffer(dependencies, input.productIndex);
  // The page may show an older quote than the saved one (two open tabs).
  if (!offer || request.data.quote_code !== offer.quoteCode) {
    return { ok: false, error: "QUOTE_EXPIRED" };
  }
  const amount = roundPaymentAmountUp(offer.price);
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    return { ok: false, error: "INVALID_DATA" };
  }
  // The customer must never be charged a price they did not see.
  if (input.displayedAmount !== amount) {
    return { ok: false, error: "PRICE_CHANGED" };
  }

  const orderId = await saveWithFreeId(dependencies, {
    quoteCode: offer.quoteCode,
    planName: offer.planName.slice(0, MAX_TEXT_LENGTH),
    destination,
    amount,
    channel: input.channel,
    paymentPhone,
    subscriptionRequest: {
      ...request.data,
      quote_code: offer.quoteCode,
      // Fixed values of our site: options we did not charge cannot be added.
      consents: [],
      payment: { type: "MANAGED_BY_PARTNER" },
      addons: [],
    },
  });
  if (!orderId) {
    return { ok: false, error: "ALREADY_ORDERED" };
  }

  const holder = request.data.policy_holder[0];
  const traveler = request.data.beneficiaries[0];
  let result: TravelCollectResult;
  try {
    result = await collect({
      reference: orderId,
      channel: input.channel,
      amount,
      paymentPhone,
      customerPhone: normalizeCameroonPhone(traveler.phone_number),
      customerName: `${holder.first_name} ${holder.last_name}`,
      customerEmail: holder.email,
      customerAddress: `${holder.address}, ${traveler.city}`,
    });
  } catch {
    result = { kind: "UNKNOWN" };
  }

  // From here the order is saved. A database error must not tell the customer
  // to pay again: the order stays PAYMENT_PENDING and is checked with our id.
  try {
    if (result.kind === "NOT_SENT") {
      await store.cancelUnsentOrder(orderId);
    } else if (result.kind === "SENT") {
      await store.saveProviderReference(orderId, result.ptn, result.providerStatus);
    }
  } catch {
    logError(`[travel] Order ${orderId}: the payment result could not be saved.`);
  }

  return result.kind === "NOT_SENT"
    ? { ok: false, error: "PROVIDER_UNAVAILABLE" }
    : { ok: true, orderId };
}

/**
 * Saves the order under a number that no other order uses.
 * Returns that number, or null if the quote already has an order.
 */
async function saveWithFreeId(
  dependencies: StartTravelPaymentDependencies,
  order: Omit<NewTravelOrder, "id">,
): Promise<string | null> {
  for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt++) {
    const id = dependencies.newOrderId();
    const result = await dependencies.store.createOrder({ ...order, id });
    if (result === "CREATED") return id;
    if (result === "ALREADY_ORDERED") return null;
  }
  throw new Error("No free order number was found.");
}

async function findOffer(
  dependencies: StartTravelPaymentDependencies,
  productIndex: unknown,
): Promise<TravelQuoteOffer | null> {
  if (
    typeof productIndex !== "number" ||
    !Number.isInteger(productIndex) ||
    productIndex < 0
  ) {
    return null;
  }
  const quote = await dependencies.getSavedQuote();
  return quote ? readTravelQuoteOffer(quote, productIndex) : null;
}

function cleanPayingPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const phone = normalizeCameroonPhone(value);
  return PAYING_PHONE.test(phone) ? phone : null;
}

function cleanDestination(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const destination = value.trim();
  return destination.length > 0 && destination.length <= MAX_TEXT_LENGTH
    ? destination
    : null;
}
