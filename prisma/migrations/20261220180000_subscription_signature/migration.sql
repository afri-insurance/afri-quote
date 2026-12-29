-- CreateTable
CREATE TABLE "SubscriptionSignature" (
    "id" VARCHAR(191) NOT NULL,
    "subscriptionId" VARCHAR(191) NOT NULL,
    "challengeId" VARCHAR(191) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "consentsVersion" VARCHAR(40) NOT NULL,
    "acceptedConsents" JSONB NOT NULL,
    "contentHash" CHAR(64) NOT NULL,
    "signedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionSignature_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: one signature per subscription.
CREATE UNIQUE INDEX "SubscriptionSignature_subscriptionId_key" ON "SubscriptionSignature"("subscriptionId");

-- CreateIndex: an SMS code signs only once.
CREATE UNIQUE INDEX "SubscriptionSignature_challengeId_key" ON "SubscriptionSignature"("challengeId");

-- AddForeignKey
ALTER TABLE "SubscriptionSignature" ADD CONSTRAINT "SubscriptionSignature_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SubscriptionSignature" ADD CONSTRAINT "SubscriptionSignature_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "SignatureChallenge"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Safety net: the fingerprint of what was signed is a SHA-256 hash.
ALTER TABLE "SubscriptionSignature" ADD CONSTRAINT "SubscriptionSignature_contentHash_check" CHECK ("contentHash" ~ '^[0-9a-f]{64}$');

-- A signature is a proof: refuse any UPDATE or DELETE on its rows.
CREATE FUNCTION "prevent_signature_change"() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path = ''
AS $$
BEGIN
    RAISE EXCEPTION 'SubscriptionSignature is append-only';
END;
$$;

CREATE TRIGGER "SubscriptionSignature_append_only"
    BEFORE UPDATE OR DELETE ON "SubscriptionSignature"
    FOR EACH ROW EXECUTE FUNCTION "prevent_signature_change"();

-- Security: block access through the Supabase Data API.
-- The website reaches the table through Prisma only.
ALTER TABLE "SubscriptionSignature" ENABLE ROW LEVEL SECURITY;