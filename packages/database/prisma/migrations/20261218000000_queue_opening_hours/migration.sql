ALTER TABLE "queues"
    ADD COLUMN "auto_schedule" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "weekly_hours" JSONB NOT NULL DEFAULT '[[],[],[],[],[],[],[]]',
    ADD COLUMN "online_booking_cutoff_minutes" INTEGER NOT NULL DEFAULT 0,
    ADD CONSTRAINT "queues_weekly_hours_check" CHECK (
        jsonb_typeof("weekly_hours") = 'array' AND jsonb_array_length("weekly_hours") = 7
    ),
    ADD CONSTRAINT "queues_online_booking_cutoff_check" CHECK (
        "online_booking_cutoff_minutes" BETWEEN 0 AND 240
    );

CREATE TABLE "queue_special_days" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "queue_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "slots" JSONB NOT NULL DEFAULT '[]',
    "note" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "queue_special_days_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "queue_special_days_queue_id_fkey" FOREIGN KEY ("queue_id") REFERENCES "queues"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "queue_special_days_slots_check" CHECK (jsonb_typeof("slots") = 'array')
);

CREATE UNIQUE INDEX "queue_special_days_organization_id_queue_id_date_key"
    ON "queue_special_days"("organization_id", "queue_id", "date");

ALTER TABLE "queue_sessions"
    ADD COLUMN "scheduled_start" TIMESTAMPTZ(3),
    ADD COLUMN "scheduled_end" TIMESTAMPTZ(3),
    ADD CONSTRAINT "queue_sessions_scheduled_slot_check" CHECK (
        ("scheduled_start" IS NULL) = ("scheduled_end" IS NULL)
        AND ("scheduled_start" IS NULL OR "scheduled_start" < "scheduled_end")
    );

-- Each opening-hours slot opens at most one session, even with several API instances.
CREATE UNIQUE INDEX "queue_sessions_organization_id_queue_id_scheduled_start_key"
    ON "queue_sessions"("organization_id", "queue_id", "scheduled_start");

-- Opening and closing on schedule is recorded as the system, not a person.
ALTER TYPE "token_event_actor" ADD VALUE 'SYSTEM';

ALTER TABLE "token_events" DROP CONSTRAINT "token_events_actor_check",
    ADD CONSTRAINT "token_events_actor_check" CHECK (
        ("actor_type" = 'STAFF' AND "actor_user_id" IS NOT NULL)
        OR ("actor_type"::text IN ('CUSTOMER', 'SYSTEM') AND "actor_user_id" IS NULL)
    );

ALTER TABLE "audit_logs" ALTER COLUMN "actor_user_id" DROP NOT NULL;
