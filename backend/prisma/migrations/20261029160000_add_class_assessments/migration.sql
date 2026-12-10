CREATE TABLE IF NOT EXISTS "class_assessments" (
    "id" TEXT NOT NULL,
    "training_class_id" TEXT NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "max_score" DECIMAL(7,2) NOT NULL DEFAULT 10,
    "weight" DECIMAL(6,2) NOT NULL DEFAULT 1,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "class_assessments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "class_assessments_max_score_positive" CHECK ("max_score" > 0),
    CONSTRAINT "class_assessments_weight_positive" CHECK ("weight" > 0)
);

CREATE TABLE IF NOT EXISTS "assessment_results" (
    "id" TEXT NOT NULL,
    "assessment_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "score" DECIMAL(7,2) NOT NULL,
    "feedback" VARCHAR(500),
    "recorded_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "assessment_results_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "assessment_results_score_nonnegative" CHECK ("score" >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS "assessment_results_assessment_id_enrollment_id_key"
    ON "assessment_results"("assessment_id", "enrollment_id");
CREATE INDEX IF NOT EXISTS "class_assessments_training_class_id_created_at_idx"
    ON "class_assessments"("training_class_id", "created_at");
CREATE INDEX IF NOT EXISTS "assessment_results_enrollment_id_updated_at_idx"
    ON "assessment_results"("enrollment_id", "updated_at");

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'class_assessments_training_class_id_fkey'
          AND conrelid = 'public.class_assessments'::regclass
    ) THEN
        ALTER TABLE public."class_assessments"
            ADD CONSTRAINT "class_assessments_training_class_id_fkey"
            FOREIGN KEY ("training_class_id") REFERENCES public."TrainingClass"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'class_assessments_created_by_id_fkey'
          AND conrelid = 'public.class_assessments'::regclass
    ) THEN
        ALTER TABLE public."class_assessments"
            ADD CONSTRAINT "class_assessments_created_by_id_fkey"
            FOREIGN KEY ("created_by_id") REFERENCES public."users"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'assessment_results_assessment_id_fkey'
          AND conrelid = 'public.assessment_results'::regclass
    ) THEN
        ALTER TABLE public."assessment_results"
            ADD CONSTRAINT "assessment_results_assessment_id_fkey"
            FOREIGN KEY ("assessment_id") REFERENCES public."class_assessments"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'assessment_results_enrollment_id_fkey'
          AND conrelid = 'public.assessment_results'::regclass
    ) THEN
        ALTER TABLE public."assessment_results"
            ADD CONSTRAINT "assessment_results_enrollment_id_fkey"
            FOREIGN KEY ("enrollment_id") REFERENCES public."Enrollment"("id")
            ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'assessment_results_recorded_by_id_fkey'
          AND conrelid = 'public.assessment_results'::regclass
    ) THEN
        ALTER TABLE public."assessment_results"
            ADD CONSTRAINT "assessment_results_recorded_by_id_fkey"
            FOREIGN KEY ("recorded_by_id") REFERENCES public."users"("id")
            ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
