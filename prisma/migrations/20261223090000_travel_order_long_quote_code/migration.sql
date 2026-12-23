-- The insurer's quote code can be too long for an index (about 2,700
-- characters at most): the order was then refused before the payment.
-- The index now uses a short fingerprint of the code. The rule is the same:
-- one order per quote, unless its payment failed.
-- The new index is created first, so the rule always applies.
CREATE UNIQUE INDEX "TravelOrder_one_active_per_quote_hash" ON "TravelOrder"(md5("quoteCode")) WHERE "status" <> 'PAYMENT_FAILED';

DROP INDEX "TravelOrder_one_active_per_quote";
