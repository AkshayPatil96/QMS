BEGIN;

ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;
ALTER TABLE "users" ADD CONSTRAINT "users_active_password_check"
    CHECK ("status" <> 'ACTIVE' OR "password_hash" IS NOT NULL);

CREATE TABLE "staff_credential_setups" (
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "staff_credential_setups_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "staff_credential_setups_user_id_fkey" FOREIGN KEY ("user_id")
        REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "staff_credential_setups_token_hash_key" ON "staff_credential_setups"("token_hash");

COMMIT;
