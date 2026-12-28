-- Birth place of an insured person: tells apart two persons with the same
-- name and birth date. Null for the persons saved before this column existed;
-- the website requires it for every new save.
ALTER TABLE "SubscriptionPerson" ADD COLUMN "birthPlace" VARCHAR(100);

-- CreateTable: who receives the death benefit (optional, 3 at most).
CREATE TABLE "SubscriptionBeneficiary" (
    "id" VARCHAR(191) NOT NULL,
    "subscriptionId" VARCHAR(191) NOT NULL,
    "position" INTEGER NOT NULL,
    "fullName" VARCHAR(100) NOT NULL,
    "relationship" VARCHAR(100) NOT NULL,
    "sharePercent" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionBeneficiary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex: with the position check below, 3 beneficiaries at most.
CREATE UNIQUE INDEX "SubscriptionBeneficiary_subscriptionId_position_key" ON "SubscriptionBeneficiary"("subscriptionId", "position");

-- AddForeignKey
ALTER TABLE "SubscriptionBeneficiary" ADD CONSTRAINT "SubscriptionBeneficiary_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Safety net: the server also checks that the shares add up to 100.
ALTER TABLE "SubscriptionBeneficiary" ADD CONSTRAINT "SubscriptionBeneficiary_position_check" CHECK ("position" BETWEEN 1 AND 3);
ALTER TABLE "SubscriptionBeneficiary" ADD CONSTRAINT "SubscriptionBeneficiary_sharePercent_check" CHECK ("sharePercent" BETWEEN 1 AND 100);

-- Security: block access through the Supabase Data API.
-- The website reaches the table through Prisma only.
ALTER TABLE "SubscriptionBeneficiary" ENABLE ROW LEVEL SECURITY;
