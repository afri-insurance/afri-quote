-- CreateTable
CREATE TABLE "TravelQuote" (
    "id" VARCHAR(191) NOT NULL,
    "response" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelQuote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TravelOrder" (
    "id" VARCHAR(191) NOT NULL,
    "quoteCode" TEXT NOT NULL,
    "planName" VARCHAR(191) NOT NULL,
    "destination" VARCHAR(191) NOT NULL,
    "amount" INTEGER NOT NULL,
    "channel" VARCHAR(10) NOT NULL,
    "paymentPhone" VARCHAR(20) NOT NULL,
    "subscriptionRequest" JSONB NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'PAYMENT_PENDING',
    "ptn" VARCHAR(100),
    "providerStatus" VARCHAR(30),
    "reviewReason" VARCHAR(40),
    "externalPolicyId" VARCHAR(191),
    "emailSentAt" TIMESTAMP(3),
    "alertedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TravelOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TravelQuote_expiresAt_idx" ON "TravelQuote"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "TravelOrder_ptn_key" ON "TravelOrder"("ptn");

-- CreateIndex
CREATE UNIQUE INDEX "TravelOrder_externalPolicyId_key" ON "TravelOrder"("externalPolicyId");

-- CreateIndex
CREATE INDEX "TravelOrder_status_idx" ON "TravelOrder"("status");

-- Safety net: one order per quote, unless its payment failed.
CREATE UNIQUE INDEX "TravelOrder_one_active_per_quote" ON "TravelOrder"("quoteCode") WHERE "status" <> 'PAYMENT_FAILED';

-- Safety nets: only known values.
ALTER TABLE "TravelOrder" ADD CONSTRAINT "TravelOrder_channel_check" CHECK ("channel" IN ('om', 'momo'));
ALTER TABLE "TravelOrder" ADD CONSTRAINT "TravelOrder_amount_check" CHECK ("amount" > 0);
ALTER TABLE "TravelOrder" ADD CONSTRAINT "TravelOrder_status_check" CHECK ("status" IN ('PAYMENT_PENDING', 'PAYMENT_FAILED', 'PAID', 'ISSUING', 'CONTRACT_ISSUED', 'REVIEW'));
ALTER TABLE "TravelOrder" ADD CONSTRAINT "TravelOrder_issued_has_policy_check" CHECK ("status" <> 'CONTRACT_ISSUED' OR "externalPolicyId" IS NOT NULL);

-- An order is never deleted, its quote, amount, channel and phone never
-- change, and an issued contract stays issued.
CREATE FUNCTION "prevent_travel_order_change"() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'TravelOrder rows cannot be deleted';
    END IF;
    IF NEW."id" <> OLD."id"
        OR NEW."quoteCode" <> OLD."quoteCode"
        OR NEW."amount" <> OLD."amount"
        OR NEW."channel" <> OLD."channel"
        OR NEW."paymentPhone" <> OLD."paymentPhone"
        OR NEW."createdAt" <> OLD."createdAt" THEN
        RAISE EXCEPTION 'The quote, amount, channel and phone of an order cannot change';
    END IF;
    IF OLD."status" = 'CONTRACT_ISSUED' AND NEW."status" <> 'CONTRACT_ISSUED' THEN
        RAISE EXCEPTION 'An issued contract cannot change status';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "TravelOrder_protected"
    BEFORE UPDATE OR DELETE ON "TravelOrder"
    FOR EACH ROW EXECUTE FUNCTION "prevent_travel_order_change"();

-- Security: block access through the Supabase Data API.
-- The website reaches these tables through Prisma only.
ALTER TABLE "TravelQuote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TravelOrder" ENABLE ROW LEVEL SECURITY;