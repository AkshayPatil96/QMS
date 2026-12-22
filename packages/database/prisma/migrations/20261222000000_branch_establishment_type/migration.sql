-- CreateEnum
CREATE TYPE "establishment_type" AS ENUM ('CLINIC', 'DENTAL_CLINIC', 'PHYSIOTHERAPY', 'AYUSH', 'DIAGNOSTIC_LAB', 'IMAGING_CENTRE', 'DAY_CARE', 'NURSING_HOME', 'HOSPITAL');

-- AlterTable
ALTER TABLE "branches" ADD COLUMN "establishment_type" "establishment_type";
