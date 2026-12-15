-- CreateTable
CREATE TABLE "SubscriptionPerson" (
    "id" VARCHAR(191) NOT NULL,
    "subscriptionId" VARCHAR(191) NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "firstName" VARCHAR(100) NOT NULL,
    "lastName" VARCHAR(100) NOT NULL,
    "birthDate" DATE NOT NULL,
    "phone" VARCHAR(20),
    "idDocumentNumber" VARCHAR(50),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionPerson_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SubscriptionPerson_subscriptionId_idx" ON "SubscriptionPerson"("subscriptionId");

-- AddForeignKey
ALTER TABLE "SubscriptionPerson" ADD CONSTRAINT "SubscriptionPerson_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Safety net: only known roles are accepted.
ALTER TABLE "SubscriptionPerson" ADD CONSTRAINT "SubscriptionPerson_role_check" CHECK ("role" IN ('POLICYHOLDER', 'SPOUSE', 'PARENT', 'CHILD'));

-- Security: block access through the Supabase Data API.
-- The website reaches the table through Prisma only.
ALTER TABLE "SubscriptionPerson" ENABLE ROW LEVEL SECURITY;