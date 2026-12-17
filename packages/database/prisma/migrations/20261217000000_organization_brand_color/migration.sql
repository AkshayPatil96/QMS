-- AlterTable
ALTER TABLE "organizations" ADD COLUMN "brand_color" TEXT,
    ADD CONSTRAINT "organizations_brand_color_check" CHECK ("brand_color" ~ '^#[0-9a-f]{6}$');
