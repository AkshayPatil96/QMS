-- AlterTable
ALTER TABLE "website_versions" ADD COLUMN     "custom_site" TEXT;

-- AlterTable
ALTER TABLE "websites" ADD COLUMN     "custom_site" TEXT,
ADD CONSTRAINT "websites_custom_site_check" CHECK ("custom_site" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- CreateIndex
CREATE UNIQUE INDEX "websites_custom_site_key" ON "websites"("custom_site");
