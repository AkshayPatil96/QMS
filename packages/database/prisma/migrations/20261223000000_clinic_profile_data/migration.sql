-- AlterTable
ALTER TABLE "organizations" ADD COLUMN "translations" JSONB;

-- AlterTable
ALTER TABLE "branches" ADD COLUMN "registration_number" TEXT,
ADD COLUMN "registration_authority" TEXT,
ADD COLUMN "registration_valid_until" DATE,
ADD COLUMN "translations" JSONB;

-- AlterTable
ALTER TABLE "services" ADD COLUMN "translations" JSONB;

-- AlterTable
ALTER TABLE "service_providers" ADD COLUMN "qualifications" TEXT,
ADD COLUMN "registration_council" TEXT,
ADD COLUMN "registration_number" TEXT,
ADD COLUMN "translations" JSONB;

-- AlterTable
ALTER TABLE "branch_services" ADD COLUMN "fee_paise" INTEGER,
ADD COLUMN "fee_note" TEXT,
ADD COLUMN "translations" JSONB,
ADD CONSTRAINT "branch_services_fee_paise_check" CHECK ("fee_paise" BETWEEN 0 AND 100000000);

-- AlterTable
ALTER TABLE "provider_assignments" ADD COLUMN "fee_paise" INTEGER,
ADD CONSTRAINT "provider_assignments_fee_paise_check" CHECK ("fee_paise" BETWEEN 0 AND 100000000);
