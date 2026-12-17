ALTER TABLE "queues"
    ADD COLUMN "online_booking_quota" INTEGER,
    ADD CONSTRAINT "queues_online_booking_quota_check" CHECK (
        "online_booking_quota" IS NULL OR "online_booking_quota" BETWEEN 1 AND 9999
    );

ALTER TABLE "queue_sessions"
    ADD COLUMN "online_booking" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "online_booking_message" TEXT,
    ADD CONSTRAINT "queue_sessions_online_booking_message_check" CHECK (
        "online_booking_message" IS NULL OR char_length("online_booking_message") BETWEEN 1 AND 120
    );
