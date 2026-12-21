-- CreateTable
CREATE TABLE "SubscriptionPayment" (
    "id" VARCHAR(191) NOT NULL,
    "subscriptionId" VARCHAR(191) NOT NULL,
    "channel" VARCHAR(10) NOT NULL,
    "amount" INTEGER NOT NULL,
    "paymentPhone" VARCHAR(20) NOT NULL,
    "ptn" VARCHAR(100),
    "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    "providerStatus" VARCHAR(30),
    "reviewReason" VARCHAR(30),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "SubscriptionPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: a Smobilpay reference belongs to one payment only.
CREATE UNIQUE INDEX "SubscriptionPayment_ptn_key" ON "SubscriptionPayment"("ptn");

-- CreateIndex
CREATE INDEX "SubscriptionPayment_subscriptionId_idx" ON "SubscriptionPayment"("subscriptionId");

-- Safety net: at most one payment in progress (or being checked) per subscription.
CREATE UNIQUE INDEX "SubscriptionPayment_one_open_per_subscription" ON "SubscriptionPayment"("subscriptionId") WHERE "status" IN ('PENDING', 'REVIEW');

-- Safety net: a subscription is paid only once.
CREATE UNIQUE INDEX "SubscriptionPayment_one_success_per_subscription" ON "SubscriptionPayment"("subscriptionId") WHERE "status" = 'SUCCESS';

-- AddForeignKey
ALTER TABLE "SubscriptionPayment" ADD CONSTRAINT "SubscriptionPayment_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Safety nets: only known values.
ALTER TABLE "SubscriptionPayment" ADD CONSTRAINT "SubscriptionPayment_channel_check" CHECK ("channel" IN ('om', 'momo'));
ALTER TABLE "SubscriptionPayment" ADD CONSTRAINT "SubscriptionPayment_amount_check" CHECK ("amount" > 0);
ALTER TABLE "SubscriptionPayment" ADD CONSTRAINT "SubscriptionPayment_status_check" CHECK ("status" IN ('PENDING', 'SUCCESS', 'FAILED', 'REVIEW'));

-- A payment is never deleted, its amount, channel, phone and subscription
-- never change, and a successful payment stays successful.
CREATE FUNCTION "prevent_payment_change"() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = ''
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'SubscriptionPayment rows cannot be deleted';
    END IF;
    IF NEW."subscriptionId" <> OLD."subscriptionId"
        OR NEW."channel" <> OLD."channel"
        OR NEW."amount" <> OLD."amount"
        OR NEW."paymentPhone" <> OLD."paymentPhone"
        OR NEW."createdAt" <> OLD."createdAt" THEN
        RAISE EXCEPTION 'The amount, channel, phone and subscription of a payment cannot change';
    END IF;
    IF OLD."status" = 'SUCCESS' AND NEW."status" <> 'SUCCESS' THEN
        RAISE EXCEPTION 'A successful payment cannot change status';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER "SubscriptionPayment_protected"
    BEFORE UPDATE OR DELETE ON "SubscriptionPayment"
    FOR EACH ROW EXECUTE FUNCTION "prevent_payment_change"();

-- Security: block access through the Supabase Data API.
-- The website reaches the table through Prisma only.
ALTER TABLE "SubscriptionPayment" ENABLE ROW LEVEL SECURITY;