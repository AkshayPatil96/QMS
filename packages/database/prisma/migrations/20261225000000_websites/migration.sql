-- AlterEnum
ALTER TYPE "media_kind" ADD VALUE 'SITE_PHOTO';

-- CreateTable
CREATE TABLE "websites" (
    "organization_id" UUID NOT NULL,
    "address" TEXT NOT NULL,
    "draft" JSONB NOT NULL,
    "published_version_id" UUID,
    "legal_approved_at" TIMESTAMPTZ(3),
    "legal_approved_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "websites_pkey" PRIMARY KEY ("organization_id"),
    CONSTRAINT "websites_address_check" CHECK ("address" ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$'),
    CONSTRAINT "websites_legal_approved_check" CHECK (("legal_approved_at" IS NULL) = ("legal_approved_by_user_id" IS NULL))
);

-- CreateTable
CREATE TABLE "website_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "published_by_user_id" UUID NOT NULL,
    "published_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "website_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "website_versions_number_check" CHECK ("number" >= 1)
);

-- CreateIndex
CREATE UNIQUE INDEX "websites_address_key" ON "websites"("address");

-- CreateIndex
CREATE UNIQUE INDEX "website_versions_organization_id_number_key" ON "website_versions"("organization_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "website_versions_organization_id_id_key" ON "website_versions"("organization_id", "id");

-- AddForeignKey
ALTER TABLE "websites" ADD CONSTRAINT "websites_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The organization is part of the key, so a site can only publish its own versions.
-- AddForeignKey
ALTER TABLE "websites" ADD CONSTRAINT "websites_organization_id_published_version_id_fkey" FOREIGN KEY ("organization_id", "published_version_id") REFERENCES "website_versions"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "websites" ADD CONSTRAINT "websites_legal_approved_by_user_id_fkey" FOREIGN KEY ("legal_approved_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "website_versions" ADD CONSTRAINT "website_versions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "website_versions" ADD CONSTRAINT "website_versions_published_by_user_id_fkey" FOREIGN KEY ("published_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
