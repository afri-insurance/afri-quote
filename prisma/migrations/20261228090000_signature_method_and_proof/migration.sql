-- A signature can now be made without an SMS code ("SIMPLE"), and keeps more proof.
-- Signatures already saved used an SMS code: the default value describes them.
ALTER TABLE "SubscriptionSignature"
    ADD COLUMN "method" VARCHAR(20) NOT NULL DEFAULT 'SMS',
    ADD COLUMN "signedByUserId" VARCHAR(191),
    ADD COLUMN "signerName" VARCHAR(201),
    ADD COLUMN "ipAddress" VARCHAR(45),
    ADD COLUMN "documentVersion" VARCHAR(80),
    ADD COLUMN "generalTermsVersion" VARCHAR(80),
    ALTER COLUMN "challengeId" DROP NOT NULL;

-- AddForeignKey: the account that signed cannot be deleted.
ALTER TABLE "SubscriptionSignature" ADD CONSTRAINT "SubscriptionSignature_signedByUserId_fkey" FOREIGN KEY ("signedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Safety net: an SMS signature always has its code, a simple one never has any
-- and always tells who signed which documents.
ALTER TABLE "SubscriptionSignature" ADD CONSTRAINT "SubscriptionSignature_method_check" CHECK (
    ("method" = 'SMS' AND "challengeId" IS NOT NULL)
    OR (
        "method" = 'SIMPLE'
        AND "challengeId" IS NULL
        AND "signedByUserId" IS NOT NULL
        AND "signerName" IS NOT NULL
        AND "documentVersion" IS NOT NULL
        AND "generalTermsVersion" IS NOT NULL
    )
);
