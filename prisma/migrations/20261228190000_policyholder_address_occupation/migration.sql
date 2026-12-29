-- Address and occupation of the policyholder, printed on the contract.
-- Null for the persons saved before these columns existed, and for the other
-- insured persons; the website requires them for every new policyholder.
ALTER TABLE "SubscriptionPerson"
    ADD COLUMN "address" VARCHAR(200),
    ADD COLUMN "occupation" VARCHAR(100);
