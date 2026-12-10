BEGIN;

CREATE TABLE IF NOT EXISTS "training_programs" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "training_programs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "training_programs_code_key"
    ON "training_programs"("code");
CREATE INDEX IF NOT EXISTS "training_programs_is_active_name_idx"
    ON "training_programs"("is_active", "name");

ALTER TABLE "Course" ADD COLUMN IF NOT EXISTS "program_id" TEXT;
CREATE INDEX IF NOT EXISTS "Course_program_id_idx"
    ON "Course"("program_id");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'Course_program_id_fkey'
          AND conrelid = '"Course"'::regclass
    ) THEN
        ALTER TABLE "Course"
        ADD CONSTRAINT "Course_program_id_fkey"
        FOREIGN KEY ("program_id") REFERENCES "training_programs"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

COMMIT;
