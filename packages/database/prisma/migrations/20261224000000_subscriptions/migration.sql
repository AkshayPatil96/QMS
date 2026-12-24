-- CreateEnum
CREATE TYPE "feature_key" AS ENUM ('TOKENS', 'APPOINTMENTS', 'WHATSAPP', 'WEBSITE');

-- CreateEnum
CREATE TYPE "website_tier" AS ENUM ('HOME', 'FULL', 'CUSTOM');

-- CreateEnum
CREATE TYPE "payment_method" AS ENUM ('UPI', 'BANK', 'CASH', 'OTHER');

-- CreateTable
CREATE TABLE "subscriptions" (
    "organization_id" UUID NOT NULL,
    "base_price_paise" INTEGER NOT NULL DEFAULT 0,
    "included_branches" INTEGER NOT NULL DEFAULT 1,
    "extra_branch_price_paise" INTEGER NOT NULL DEFAULT 0,
    "active_until" DATE,
    "grace_days" INTEGER NOT NULL DEFAULT 7,
    "paused_at" TIMESTAMPTZ(3),
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("organization_id"),
    CONSTRAINT "subscriptions_base_price_paise_check" CHECK ("base_price_paise" >= 0),
    CONSTRAINT "subscriptions_included_branches_check" CHECK ("included_branches" >= 1),
    CONSTRAINT "subscriptions_extra_branch_price_paise_check" CHECK ("extra_branch_price_paise" >= 0),
    CONSTRAINT "subscriptions_grace_days_check" CHECK ("grace_days" BETWEEN 0 AND 90)
);

-- CreateTable
CREATE TABLE "subscription_features" (
    "organization_id" UUID NOT NULL,
    "feature" "feature_key" NOT NULL,
    "price_paise" INTEGER NOT NULL DEFAULT 0,
    "website_tier" "website_tier",
    "ends_on" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_features_pkey" PRIMARY KEY ("organization_id","feature"),
    CONSTRAINT "subscription_features_price_paise_check" CHECK ("price_paise" >= 0),
    CONSTRAINT "subscription_features_website_tier_check" CHECK (("feature" = 'WEBSITE') = ("website_tier" IS NOT NULL))
);

-- CreateTable
CREATE TABLE "subscription_payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "paid_on" DATE NOT NULL,
    "method" "payment_method" NOT NULL,
    "reference" TEXT,
    "covers_from" DATE NOT NULL,
    "covers_until" DATE NOT NULL,
    "recorded_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voided_at" TIMESTAMPTZ(3),
    "voided_by_user_id" UUID,

    CONSTRAINT "subscription_payments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscription_payments_amount_paise_check" CHECK ("amount_paise" > 0),
    CONSTRAINT "subscription_payments_period_check" CHECK ("covers_from" <= "covers_until"),
    CONSTRAINT "subscription_payments_voided_check" CHECK (("voided_at" IS NULL) = ("voided_by_user_id" IS NULL))
);

-- CreateIndex
CREATE INDEX "subscription_payments_organization_id_paid_on_idx" ON "subscription_payments"("organization_id", "paid_on");

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_features" ADD CONSTRAINT "subscription_features_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "subscriptions"("organization_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_voided_by_user_id_fkey" FOREIGN KEY ("voided_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Existing organizations keep working: free tokens, no end date, current branches included.
INSERT INTO "subscriptions" ("organization_id", "included_branches")
SELECT o."id", GREATEST(1, COUNT(b."id"))
FROM "organizations" o
LEFT JOIN "branches" b ON b."organization_id" = o."id" AND b."status" = 'ACTIVE'
GROUP BY o."id";

INSERT INTO "subscription_features" ("organization_id", "feature")
SELECT "organization_id", 'TOKENS' FROM "subscriptions";
