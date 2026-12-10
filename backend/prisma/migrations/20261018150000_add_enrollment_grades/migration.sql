CREATE TABLE IF NOT EXISTS "enrollment_grades" (
    "id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "score" DECIMAL(4,2) NOT NULL,
    "feedback" VARCHAR(500),
    "recorded_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "enrollment_grades_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "enrollment_grades_enrollment_id_key" ON "enrollment_grades"("enrollment_id");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'enrollment_grades_enrollment_id_fkey'
          AND conrelid = 'public.enrollment_grades'::regclass
    ) THEN
        ALTER TABLE public."enrollment_grades"
            ADD CONSTRAINT "enrollment_grades_enrollment_id_fkey"
            FOREIGN KEY ("enrollment_id") REFERENCES public."Enrollment"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'enrollment_grades_recorded_by_id_fkey'
          AND conrelid = 'public.enrollment_grades'::regclass
    ) THEN
        ALTER TABLE public."enrollment_grades"
            ADD CONSTRAINT "enrollment_grades_recorded_by_id_fkey"
            FOREIGN KEY ("recorded_by_id") REFERENCES public."users"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'enrollment_grades_score_range_check'
          AND conrelid = 'public.enrollment_grades'::regclass
    ) THEN
        ALTER TABLE public."enrollment_grades"
            ADD CONSTRAINT "enrollment_grades_score_range_check"
            CHECK ("score" >= 0 AND "score" <= 10);
    END IF;
END $$;
