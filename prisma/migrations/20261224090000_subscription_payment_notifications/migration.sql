-- When the customer and the staff received their email about a paid subscription.
-- The trigger "prevent_payment_change" does not protect these columns on
-- purpose: they are written after the payment has succeeded.
ALTER TABLE "SubscriptionPayment" ADD COLUMN "customerNotifiedAt" TIMESTAMP(3);
ALTER TABLE "SubscriptionPayment" ADD COLUMN "staffNotifiedAt" TIMESTAMP(3);
