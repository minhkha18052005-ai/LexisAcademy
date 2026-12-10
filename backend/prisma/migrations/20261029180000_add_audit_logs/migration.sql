CREATE TABLE IF NOT EXISTS "audit_logs" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT,
    "actor_role" "UserRole",
    "http_method" VARCHAR(10) NOT NULL,
    "route" VARCHAR(200) NOT NULL,
    "status_code" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "audit_logs_created_at_id_idx"
    ON "audit_logs"("created_at", "id");
CREATE INDEX IF NOT EXISTS "audit_logs_actor_id_created_at_idx"
    ON "audit_logs"("actor_id", "created_at");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'audit_logs_actor_id_fkey'
          AND conrelid = 'public.audit_logs'::regclass
    ) THEN
        ALTER TABLE public."audit_logs"
            ADD CONSTRAINT "audit_logs_actor_id_fkey"
            FOREIGN KEY ("actor_id") REFERENCES public."users"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
