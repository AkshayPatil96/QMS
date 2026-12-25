-- AlterTable
ALTER TABLE "websites" ADD COLUMN     "domain" TEXT,
ADD COLUMN     "domain_active_at" TIMESTAMPTZ(3),
ADD COLUMN     "domain_checked_at" TIMESTAMPTZ(3),
ADD COLUMN     "domain_records" JSONB,
ADD CONSTRAINT "websites_domain_check" CHECK ("domain" ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' AND "domain" !~ '^www\.'),
ADD CONSTRAINT "websites_domain_state_check" CHECK (
    num_nonnulls("domain", "domain_checked_at", "domain_records") IN (0, 3)
    AND ("domain_active_at" IS NULL OR "domain" IS NOT NULL)
);

-- CreateIndex
CREATE UNIQUE INDEX "websites_domain_key" ON "websites"("domain");
