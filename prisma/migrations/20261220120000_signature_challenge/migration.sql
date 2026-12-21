-- CreateTable
CREATE TABLE "SignatureChallenge" (
    "id" VARCHAR(191) NOT NULL,
    "subscriptionId" VARCHAR(191) NOT NULL,
    "codeHash" CHAR(64) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SignatureChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SignatureChallenge_subscriptionId_createdAt_idx" ON "SignatureChallenge"("subscriptionId", "createdAt");

-- AddForeignKey
ALTER TABLE "SignatureChallenge" ADD CONSTRAINT "SignatureChallenge_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Safety net: only a hash is stored (64 hex characters), never a code.
ALTER TABLE "SignatureChallenge" ADD CONSTRAINT "SignatureChallenge_codeHash_check" CHECK ("codeHash" ~ '^[0-9a-f]{64}$');

-- Safety net: at most 5 wrong codes.
ALTER TABLE "SignatureChallenge" ADD CONSTRAINT "SignatureChallenge_attempts_check" CHECK ("attempts" BETWEEN 0 AND 5);

-- Safety net: a code expires after it is created.
ALTER TABLE "SignatureChallenge" ADD CONSTRAINT "SignatureChallenge_expiresAt_check" CHECK ("expiresAt" > "createdAt");

-- Security: block access through the Supabase Data API.
-- The website reaches the table through Prisma only.
ALTER TABLE "SignatureChallenge" ENABLE ROW LEVEL SECURITY;