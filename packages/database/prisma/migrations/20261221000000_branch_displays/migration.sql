-- CreateTable
CREATE TABLE "branch_displays" (
    "branch_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "key_hash" TEXT NOT NULL,

    CONSTRAINT "branch_displays_pkey" PRIMARY KEY ("branch_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "branch_displays_key_hash_key" ON "branch_displays"("key_hash");

-- CreateIndex
CREATE UNIQUE INDEX "branch_displays_organization_id_branch_id_key" ON "branch_displays"("organization_id", "branch_id");

-- AddForeignKey
ALTER TABLE "branch_displays" ADD CONSTRAINT "branch_displays_organization_id_branch_id_fkey" FOREIGN KEY ("organization_id", "branch_id") REFERENCES "branches"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

