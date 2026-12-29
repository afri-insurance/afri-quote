-- CreateTable
CREATE TABLE "SubscriptionStatusHistory" (
    "id" VARCHAR(191) NOT NULL,
    "subscriptionId" VARCHAR(191) NOT NULL,
    "fromStatusId" INTEGER,
    "toStatusId" INTEGER NOT NULL,
    "reason" VARCHAR(255),
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubscriptionStatusHistory_subscriptionId_idx" ON "SubscriptionStatusHistory"("subscriptionId");

-- AddForeignKey
ALTER TABLE "SubscriptionStatusHistory" ADD CONSTRAINT "SubscriptionStatusHistory_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionStatusHistory" ADD CONSTRAINT "SubscriptionStatusHistory_fromStatusId_fkey" FOREIGN KEY ("fromStatusId") REFERENCES "SubscriptionStatus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionStatusHistory" ADD CONSTRAINT "SubscriptionStatusHistory_toStatusId_fkey" FOREIGN KEY ("toStatusId") REFERENCES "SubscriptionStatus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Audit trail is append-only: refuse any UPDATE or DELETE on its rows.
CREATE FUNCTION "prevent_status_history_change"() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = ''
AS $$
BEGIN
    RAISE EXCEPTION 'SubscriptionStatusHistory is append-only';
END;
$$;

CREATE TRIGGER "SubscriptionStatusHistory_append_only"
    BEFORE UPDATE OR DELETE ON "SubscriptionStatusHistory"
    FOR EACH ROW EXECUTE FUNCTION "prevent_status_history_change"();

-- Security: block access through the Supabase Data API.
-- The website reaches the table through Prisma only.
ALTER TABLE "SubscriptionStatusHistory" ENABLE ROW LEVEL SECURITY;