ALTER TYPE "NotificationType" ADD VALUE 'QUIZ_PUBLISHED';
ALTER TYPE "NotificationType" ADD VALUE 'QUIZ_SUBMITTED';

CREATE TYPE "QuizAttemptStatus" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'EXPIRED');

CREATE TABLE "learning_questions" (
    "id" TEXT NOT NULL,
    "training_class_id" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "correct_option_index" INTEGER NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "learning_questions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "learning_quizzes" (
    "id" TEXT NOT NULL,
    "training_class_id" TEXT NOT NULL,
    "assessment_id" TEXT NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "opens_at" TIMESTAMP(3),
    "due_at" TIMESTAMP(3),
    "duration_minutes" INTEGER NOT NULL,
    "attempt_limit" INTEGER NOT NULL DEFAULT 1,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMP(3),
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "learning_quizzes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "learning_quiz_questions" (
    "quiz_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "points" DECIMAL(6,2) NOT NULL DEFAULT 1,
    CONSTRAINT "learning_quiz_questions_pkey" PRIMARY KEY ("quiz_id", "question_id")
);

CREATE TABLE "learning_quiz_attempts" (
    "id" TEXT NOT NULL,
    "quiz_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "status" "QuizAttemptStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "submitted_at" TIMESTAMP(3),
    "score" DECIMAL(7,2),
    CONSTRAINT "learning_quiz_attempts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "learning_quiz_attempt_answers" (
    "attempt_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "prompt_snapshot" TEXT NOT NULL,
    "options_snapshot" JSONB NOT NULL,
    "correct_option_index" INTEGER NOT NULL,
    "selected_option_index" INTEGER,
    "points_possible" DECIMAL(6,2) NOT NULL,
    "points_awarded" DECIMAL(6,2) NOT NULL DEFAULT 0,
    CONSTRAINT "learning_quiz_attempt_answers_pkey" PRIMARY KEY ("attempt_id", "question_id")
);

CREATE UNIQUE INDEX "learning_quizzes_assessment_id_key" ON "learning_quizzes"("assessment_id");
CREATE INDEX "learning_questions_training_class_id_created_at_idx" ON "learning_questions"("training_class_id", "created_at");
CREATE INDEX "learning_quizzes_training_class_id_is_published_opens_at_due_at_idx" ON "learning_quizzes"("training_class_id", "is_published", "opens_at", "due_at");
CREATE UNIQUE INDEX "learning_quiz_questions_quiz_id_position_key" ON "learning_quiz_questions"("quiz_id", "position");
CREATE UNIQUE INDEX "learning_quiz_attempts_quiz_id_enrollment_id_attempt_number_key" ON "learning_quiz_attempts"("quiz_id", "enrollment_id", "attempt_number");
CREATE INDEX "learning_quiz_attempts_enrollment_id_quiz_id_status_idx" ON "learning_quiz_attempts"("enrollment_id", "quiz_id", "status");
CREATE INDEX "learning_quiz_attempts_quiz_id_submitted_at_idx" ON "learning_quiz_attempts"("quiz_id", "submitted_at");
CREATE UNIQUE INDEX "learning_quiz_attempt_answers_attempt_id_position_key" ON "learning_quiz_attempt_answers"("attempt_id", "position");

ALTER TABLE "learning_questions" ADD CONSTRAINT "learning_questions_training_class_id_fkey" FOREIGN KEY ("training_class_id") REFERENCES "TrainingClass"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_questions" ADD CONSTRAINT "learning_questions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_quizzes" ADD CONSTRAINT "learning_quizzes_training_class_id_fkey" FOREIGN KEY ("training_class_id") REFERENCES "TrainingClass"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_quizzes" ADD CONSTRAINT "learning_quizzes_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "class_assessments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_quizzes" ADD CONSTRAINT "learning_quizzes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_quiz_questions" ADD CONSTRAINT "learning_quiz_questions_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "learning_quizzes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_quiz_questions" ADD CONSTRAINT "learning_quiz_questions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "learning_questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_quiz_attempts" ADD CONSTRAINT "learning_quiz_attempts_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "learning_quizzes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_quiz_attempts" ADD CONSTRAINT "learning_quiz_attempts_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_quiz_attempt_answers" ADD CONSTRAINT "learning_quiz_attempt_answers_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "learning_quiz_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_quiz_attempt_answers" ADD CONSTRAINT "learning_quiz_attempt_answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "learning_questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
