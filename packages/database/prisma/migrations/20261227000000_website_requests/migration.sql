-- A payment without a period is paid once, such as a design fee.
ALTER TABLE "subscription_payments" ALTER COLUMN "covers_from" DROP NOT NULL,
ALTER COLUMN "covers_until" DROP NOT NULL,
DROP CONSTRAINT "subscription_payments_period_check",
ADD CONSTRAINT "subscription_payments_period_check" CHECK (
    num_nulls("covers_from", "covers_until") = 2
    OR (num_nulls("covers_from", "covers_until") = 0 AND "covers_from" <= "covers_until")
);

-- CreateTable
CREATE TABLE "website_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "links" TEXT[] NOT NULL,
    "wishes" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "price_paise" INTEGER,
    "agreed_at" TIMESTAMPTZ(3),
    "note" TEXT,
    "closed_at" TIMESTAMPTZ(3),
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "website_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "website_requests_links_check" CHECK (cardinality("links") <= 5),
    CONSTRAINT "website_requests_price_paise_check" CHECK ("price_paise" > 0),
    CONSTRAINT "website_requests_agreed_check" CHECK (("price_paise" IS NULL) = ("agreed_at" IS NULL))
);

-- CreateIndex
CREATE INDEX "website_requests_organization_id_idx" ON "website_requests"("organization_id");

CREATE UNIQUE INDEX "website_requests_one_open_per_organization"
    ON "website_requests" ("organization_id") WHERE "closed_at" IS NULL;

-- AddForeignKey
ALTER TABLE "website_requests" ADD CONSTRAINT "website_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "website_requests" ADD CONSTRAINT "website_requests_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
