-- CreateEnum
CREATE TYPE "whatsapp_message_kind" AS ENUM ('CONFIRMED', 'NEAR', 'CALLED');

-- CreateEnum
CREATE TYPE "whatsapp_message_status" AS ENUM ('PENDING', 'SENDING', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'SKIPPED', 'UNCONFIRMED');

-- AlterTable
ALTER TABLE "business_settings"
    ADD COLUMN "whatsapp_confirmed" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "whatsapp_near" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "whatsapp_called" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "whatsapp_near_count" INTEGER NOT NULL DEFAULT 3,
    ADD COLUMN "whatsapp_language" TEXT NOT NULL DEFAULT 'en',
    ADD CONSTRAINT "business_settings_whatsapp_near_count_check" CHECK ("whatsapp_near_count" BETWEEN 1 AND 10),
    ADD CONSTRAINT "business_settings_whatsapp_language_check" CHECK ("whatsapp_language" IN ('en', 'mr', 'hi'));

-- AlterTable
ALTER TABLE "queue_sessions" ADD COLUMN "alerts_revision" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "subscription_features" ADD COLUMN "message_limit" INTEGER;
UPDATE "subscription_features" SET "message_limit" = 3000 WHERE "feature" = 'WHATSAPP';
ALTER TABLE "subscription_features"
    ADD CONSTRAINT "subscription_features_message_limit_check" CHECK (
        ("feature" = 'WHATSAPP') = ("message_limit" IS NOT NULL) AND "message_limit" > 0
    );

-- AlterTable
-- A walk-in patient who agrees to WhatsApp messages also gets a tracking page.
ALTER TABLE "tokens"
    ADD COLUMN "whatsapp_agreed_at" TIMESTAMPTZ(3),
    ADD COLUMN "whatsapp_phone" TEXT,
    ADD COLUMN "whatsapp_off_at" TIMESTAMPTZ(3),
    DROP CONSTRAINT "tokens_tracking_fields_check",
    ADD CONSTRAINT "tokens_tracking_fields_check" CHECK (
        num_nulls("tracking_key_hash", "tracking_key_version", "tracking_expires_at") IN (0, 3)
        AND "tracking_key_version" > 0
        AND ("source" = 'WALK_IN' OR "tracking_key_hash" IS NOT NULL)
        AND ("source" = 'ONLINE_BOOKING' OR "entry_channel" IS NULL)
    ),
    ADD CONSTRAINT "tokens_whatsapp_check" CHECK (
        ("whatsapp_agreed_at" IS NULL) = ("whatsapp_phone" IS NULL)
        AND ("whatsapp_agreed_at" IS NULL OR "tracking_key_hash" IS NOT NULL)
        AND "whatsapp_phone" ~ '^\+[1-9][0-9]{6,14}$'
    );

-- CreateTable
CREATE TABLE "whatsapp_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "token_id" UUID NOT NULL,
    "kind" "whatsapp_message_kind" NOT NULL,
    "status" "whatsapp_message_status" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMPTZ(3),
    "sender_id" TEXT,
    "provider_message_id" TEXT,
    "wa_user_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_stops" (
    "phone" TEXT NOT NULL,
    "stopped_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_stops_pkey" PRIMARY KEY ("phone")
);

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_messages_provider_message_id_key" ON "whatsapp_messages"("provider_message_id");

-- CreateIndex
CREATE INDEX "whatsapp_messages_status_created_at_idx" ON "whatsapp_messages"("status", "created_at");

-- CreateIndex
CREATE INDEX "whatsapp_messages_organization_id_created_at_idx" ON "whatsapp_messages"("organization_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_messages_organization_id_token_id_kind_key" ON "whatsapp_messages"("organization_id", "token_id", "kind");

-- AddForeignKey
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_organization_id_token_id_fkey" FOREIGN KEY ("organization_id", "token_id") REFERENCES "tokens"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
