CREATE TABLE "queue_displays" (
    "queue_id" UUID NOT NULL,
    "key_hash" TEXT NOT NULL,
    CONSTRAINT "queue_displays_pkey" PRIMARY KEY ("queue_id"),
    CONSTRAINT "queue_displays_queue_id_fkey" FOREIGN KEY ("queue_id") REFERENCES "queues"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "queue_displays_key_hash_key" ON "queue_displays"("key_hash");
