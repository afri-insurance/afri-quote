-- NIU (Numéro Identifiant Unique) of the policyholder: the taxpayer number.
-- Optional: null when the customer does not give it.
ALTER TABLE "SubscriptionPerson" ADD COLUMN "taxId" VARCHAR(50);
