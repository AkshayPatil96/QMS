-- AlterTable
ALTER TABLE "branches"
    ADD COLUMN "maps_url" TEXT,
    ADD COLUMN "weekly_hours" JSONB,
    ADD CONSTRAINT "branches_weekly_hours_check" CHECK (
        jsonb_typeof("weekly_hours") = 'array' AND jsonb_array_length("weekly_hours") = 7
    );

-- AlterTable
ALTER TABLE "business_settings" ADD COLUMN "show_doctor_photos" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "provider_branch_hours" (
    "organization_id" UUID NOT NULL,
    "provider_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "weekly_hours" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provider_branch_hours_pkey" PRIMARY KEY ("provider_id","branch_id"),
    CONSTRAINT "provider_branch_hours_weekly_hours_check" CHECK (
        jsonb_typeof("weekly_hours") = 'array' AND jsonb_array_length("weekly_hours") = 7
    )
);

-- CreateIndex
CREATE INDEX "provider_branch_hours_organization_id_branch_id_idx" ON "provider_branch_hours"("organization_id", "branch_id");

-- AddForeignKey
ALTER TABLE "provider_branch_hours" ADD CONSTRAINT "provider_branch_hours_organization_id_provider_id_fkey" FOREIGN KEY ("organization_id", "provider_id") REFERENCES "service_providers"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_branch_hours" ADD CONSTRAINT "provider_branch_hours_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
