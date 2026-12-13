-- CreateTable
CREATE TABLE "SubscriptionStatus" (
    "id" INTEGER NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "label" VARCHAR(120) NOT NULL,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "SubscriptionStatus_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SubscriptionStatus_code_key" ON "SubscriptionStatus"("code");

-- Security: block access through the Supabase Data API.
-- The website reaches the table through Prisma only.
ALTER TABLE "SubscriptionStatus" ENABLE ROW LEVEL SECURITY;

-- Seed: the 7 statuses. Codes must match SUBSCRIPTION_STATUSES
-- in src/server/subscription/statuses.ts.
INSERT INTO "SubscriptionStatus" ("id", "code", "label", "sortOrder") VALUES
    (1, 'DRAFT', 'Brouillon', 1),
    (2, 'DETAILS_COMPLETED', 'Informations complètes', 2),
    (3, 'SIGNED', 'Signée', 3),
    (4, 'PAYMENT_PENDING', 'Paiement en cours', 4),
    (5, 'PAID', 'Payée', 5),
    (6, 'CONTRACT_ISSUED', 'Contrat émis', 6),
    (7, 'CANCELLED', 'Annulée', 7);