-- When the team was warned that a person must check the payment.
-- The trigger "prevent_payment_change" does not protect this column on
-- purpose: it is written after the payment is created.
ALTER TABLE "SubscriptionPayment" ADD COLUMN "alertedAt" TIMESTAMP(3);
