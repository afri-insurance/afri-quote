-- CreateTable
CREATE TABLE "Subscription" (
    "id" VARCHAR(191) NOT NULL,
    "userId" VARCHAR(191) NOT NULL,
    "productId" VARCHAR(40) NOT NULL,
    "quoteSelection" JSONB NOT NULL,
    "premiumAmount" INTEGER NOT NULL,
    "statusId" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Subscription_userId_idx" ON "Subscription"("userId");

-- CreateIndex
CREATE INDEX "Subscription_statusId_idx" ON "Subscription"("statusId");

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_statusId_fkey" FOREIGN KEY ("statusId") REFERENCES "SubscriptionStatus"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Safety net: the database itself refuses a zero or negative premium.
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_premiumAmount_positive" CHECK ("premiumAmount" > 0);

-- Security: block access through the Supabase Data API.
-- The website reaches the table through Prisma only.
ALTER TABLE "Subscription" ENABLE ROW LEVEL SECURITY;