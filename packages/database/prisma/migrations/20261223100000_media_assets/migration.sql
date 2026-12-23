-- CreateEnum
CREATE TYPE "media_kind" AS ENUM ('LOGO', 'PROVIDER_PHOTO', 'REGISTRATION_CERTIFICATE');

-- CreateEnum
CREATE TYPE "media_status" AS ENUM ('PENDING', 'READY');

-- CreateTable
CREATE TABLE "media_assets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "kind" "media_kind" NOT NULL,
    "status" "media_status" NOT NULL DEFAULT 'PENDING',
    "storage_key" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "byte_size" INTEGER NOT NULL,
    "file_name" TEXT NOT NULL,
    "uploaded_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "media_assets_byte_size_check" CHECK ("byte_size" > 0)
);

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_storage_key_key" ON "media_assets"("storage_key");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_organization_id_id_key" ON "media_assets"("organization_id", "id");

-- CreateIndex
CREATE INDEX "media_assets_organization_id_kind_idx" ON "media_assets"("organization_id", "kind");

-- CreateIndex
CREATE INDEX "media_assets_status_created_at_idx" ON "media_assets"("status", "created_at");

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "branches" ADD COLUMN "registration_certificate_id" UUID;

-- AlterTable
ALTER TABLE "service_providers" ADD COLUMN "photo_id" UUID;

-- The organization is part of each key, so a record can only point at its own organization's files.
-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_organization_id_registration_certificate_id_fkey" FOREIGN KEY ("organization_id", "registration_certificate_id") REFERENCES "media_assets"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_providers" ADD CONSTRAINT "service_providers_organization_id_photo_id_fkey" FOREIGN KEY ("organization_id", "photo_id") REFERENCES "media_assets"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
