ALTER TYPE "token_source" ADD VALUE 'ONLINE_BOOKING';
CREATE TYPE "booking_entry_channel" AS ENUM ('QR');
CREATE TYPE "token_event_actor" AS ENUM ('STAFF', 'CUSTOMER');

ALTER TABLE "queues" ADD COLUMN "allow_public_booking" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "tokens"
  ADD COLUMN "entry_channel" "booking_entry_channel",
  ADD COLUMN "tracking_key_hash" TEXT,
  ADD COLUMN "tracking_key_version" INTEGER,
  ADD COLUMN "tracking_expires_at" TIMESTAMPTZ(3),
  ADD CONSTRAINT "tokens_tracking_fields_check" CHECK (
    (source::text = 'WALK_IN' AND entry_channel IS NULL AND tracking_key_hash IS NULL
      AND tracking_key_version IS NULL AND tracking_expires_at IS NULL)
    OR
    (source::text = 'ONLINE_BOOKING' AND tracking_key_hash IS NOT NULL
      AND tracking_key_version IS NOT NULL AND tracking_key_version > 0
      AND tracking_expires_at IS NOT NULL)
  );
CREATE UNIQUE INDEX "tokens_tracking_key_hash_key" ON "tokens"("tracking_key_hash");
CREATE UNIQUE INDEX "tokens_organization_id_session_id_source_issuance_key_key"
  ON "tokens"("organization_id", "session_id", "source", "issuance_key");
DROP INDEX "tokens_organization_id_session_id_issuance_key_key";

ALTER TABLE "token_events"
  ALTER COLUMN "actor_user_id" DROP NOT NULL,
  ADD COLUMN "actor_type" "token_event_actor" NOT NULL DEFAULT 'STAFF',
  ADD CONSTRAINT "token_events_actor_check" CHECK (
    (actor_type = 'STAFF' AND actor_user_id IS NOT NULL)
    OR (actor_type = 'CUSTOMER' AND actor_user_id IS NULL)
  );
