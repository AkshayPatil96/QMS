-- CreateEnum
CREATE TYPE "queue_session_status" AS ENUM ('OPEN', 'PAUSED', 'CLOSED');

-- CreateEnum
CREATE TYPE "token_status" AS ENUM ('WAITING', 'CALLED', 'IN_SERVICE', 'SKIPPED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "token_source" AS ENUM ('WALK_IN');

-- CreateEnum
CREATE TYPE "token_event_action" AS ENUM ('ISSUED', 'CHECKED_IN', 'ASSIGNED', 'CALLED', 'RECALLED', 'STARTED', 'COMPLETED', 'SKIPPED', 'REQUEUED', 'CANCELLED', 'NO_SHOW');

-- CreateTable
CREATE TABLE "queues" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "token_prefix" TEXT NOT NULL,
    "max_tokens" INTEGER,
    "requires_check_in" BOOLEAN NOT NULL DEFAULT false,
    "status" "record_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "queues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "queue_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "queue_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "service_date" DATE NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "status" "queue_session_status" NOT NULL DEFAULT 'OPEN',
    "timezone" TEXT NOT NULL,
    "token_prefix" TEXT NOT NULL,
    "max_tokens" INTEGER,
    "requires_check_in" BOOLEAN NOT NULL,
    "next_token_number" INTEGER NOT NULL DEFAULT 1,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "opened_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(3),

    CONSTRAINT "queue_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,
    "provider_id" UUID,
    "number" INTEGER NOT NULL,
    "display_label" TEXT NOT NULL,
    "source" "token_source" NOT NULL DEFAULT 'WALK_IN',
    "customer_name" TEXT NOT NULL,
    "customer_phone" TEXT,
    "status" "token_status" NOT NULL DEFAULT 'WAITING',
    "checked_in_at" TIMESTAMPTZ(3),
    "waiting_since" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "called_at" TIMESTAMPTZ(3),
    "started_at" TIMESTAMPTZ(3),
    "resolved_at" TIMESTAMPTZ(3),
    "issuance_key" UUID NOT NULL,
    "issuance_fingerprint" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "token_id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "action" "token_event_action" NOT NULL,
    "previous_status" "token_status",
    "next_status" "token_status",
    "reason" TEXT,
    "revision" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "token_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "queues_organization_id_branch_id_service_id_key" ON "queues"("organization_id", "branch_id", "service_id");

-- CreateIndex
CREATE UNIQUE INDEX "queues_organization_id_id_branch_id_service_id_key" ON "queues"("organization_id", "id", "branch_id", "service_id");

-- CreateIndex
CREATE UNIQUE INDEX "queue_sessions_service_date_ordinal_key" ON "queue_sessions"("organization_id", "queue_id", "service_date", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "queue_sessions_offering_key" ON "queue_sessions"("organization_id", "id", "branch_id", "service_id");

-- CreateIndex
CREATE INDEX "tokens_session_status_waiting_idx" ON "tokens"("organization_id", "session_id", "status", "waiting_since", "number");

-- CreateIndex
CREATE INDEX "tokens_organization_id_provider_id_branch_id_service_id_idx" ON "tokens"("organization_id", "provider_id", "branch_id", "service_id");

-- CreateIndex
CREATE UNIQUE INDEX "tokens_organization_id_id_key" ON "tokens"("organization_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "tokens_organization_id_session_id_number_key" ON "tokens"("organization_id", "session_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "tokens_organization_id_session_id_issuance_key_key" ON "tokens"("organization_id", "session_id", "issuance_key");

-- CreateIndex
CREATE INDEX "token_events_organization_id_actor_user_id_idx" ON "token_events"("organization_id", "actor_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "token_events_organization_id_token_id_revision_key" ON "token_events"("organization_id", "token_id", "revision");

-- AddForeignKey
ALTER TABLE "queues" ADD CONSTRAINT "queues_organization_id_branch_id_service_id_fkey" FOREIGN KEY ("organization_id", "branch_id", "service_id") REFERENCES "branch_services"("organization_id", "branch_id", "service_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_sessions" ADD CONSTRAINT "queue_sessions_organization_id_queue_id_branch_id_service__fkey" FOREIGN KEY ("organization_id", "queue_id", "branch_id", "service_id") REFERENCES "queues"("organization_id", "id", "branch_id", "service_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tokens" ADD CONSTRAINT "tokens_organization_id_session_id_branch_id_service_id_fkey" FOREIGN KEY ("organization_id", "session_id", "branch_id", "service_id") REFERENCES "queue_sessions"("organization_id", "id", "branch_id", "service_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tokens" ADD CONSTRAINT "tokens_organization_id_provider_id_branch_id_service_id_fkey" FOREIGN KEY ("organization_id", "provider_id", "branch_id", "service_id") REFERENCES "provider_assignments"("organization_id", "provider_id", "branch_id", "service_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_events" ADD CONSTRAINT "token_events_organization_id_token_id_fkey" FOREIGN KEY ("organization_id", "token_id") REFERENCES "tokens"("organization_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_events" ADD CONSTRAINT "token_events_organization_id_actor_user_id_fkey" FOREIGN KEY ("organization_id", "actor_user_id") REFERENCES "memberships"("organization_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "queue_sessions_one_active_per_queue"
    ON "queue_sessions" ("organization_id", "queue_id") WHERE "status" IN ('OPEN', 'PAUSED');

CREATE UNIQUE INDEX "tokens_one_active_per_provider"
    ON "tokens" ("organization_id", "provider_id") WHERE "status" IN ('CALLED', 'IN_SERVICE');

ALTER TABLE "queues" ADD CONSTRAINT "queues_policy_check"
    CHECK ("token_prefix" ~ '^[A-Z0-9]{1,8}$' AND ("max_tokens" IS NULL OR "max_tokens" > 0));

ALTER TABLE "queue_sessions" ADD CONSTRAINT "queue_sessions_values_check"
    CHECK ("ordinal" > 0 AND "next_token_number" > 0 AND "revision" >= 0
        AND "token_prefix" ~ '^[A-Z0-9]{1,8}$' AND ("max_tokens" IS NULL OR "max_tokens" > 0)
        AND (("status" = 'CLOSED') = ("closed_at" IS NOT NULL)));

ALTER TABLE "tokens" ADD CONSTRAINT "tokens_values_check"
    CHECK ("number" > 0 AND ("status" NOT IN ('CALLED', 'IN_SERVICE') OR "provider_id" IS NOT NULL));
