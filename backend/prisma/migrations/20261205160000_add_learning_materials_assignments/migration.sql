ALTER TYPE "NotificationType" ADD VALUE 'LEARNING_MATERIAL_PUBLISHED';
ALTER TYPE "NotificationType" ADD VALUE 'ASSIGNMENT_PUBLISHED';
ALTER TYPE "NotificationType" ADD VALUE 'ASSIGNMENT_SUBMITTED';
ALTER TYPE "NotificationSource" ADD VALUE 'LEARNING_CONTENT';

CREATE TABLE "learning_materials" (
    "id" TEXT NOT NULL,
    "training_class_id" TEXT NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "storage_key" VARCHAR(64) NOT NULL,
    "original_filename" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "file_size" INTEGER NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "learning_materials_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "learning_assignments" (
    "id" TEXT NOT NULL,
    "training_class_id" TEXT NOT NULL,
    "assessment_id" TEXT NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "due_at" TIMESTAMP(3),
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMP(3),
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "learning_assignments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "assignment_submissions" (
    "id" TEXT NOT NULL,
    "assignment_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "content" TEXT,
    "storage_key" VARCHAR(64),
    "original_filename" VARCHAR(255),
    "mime_type" VARCHAR(100),
    "file_size" INTEGER,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "assignment_submissions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "learning_materials_storage_key_key" ON "learning_materials"("storage_key");
CREATE INDEX "learning_materials_training_class_id_is_published_created_at_idx" ON "learning_materials"("training_class_id", "is_published", "created_at");
CREATE UNIQUE INDEX "learning_assignments_assessment_id_key" ON "learning_assignments"("assessment_id");
CREATE INDEX "learning_assignments_training_class_id_is_published_due_at_idx" ON "learning_assignments"("training_class_id", "is_published", "due_at");
CREATE UNIQUE INDEX "assignment_submissions_storage_key_key" ON "assignment_submissions"("storage_key");
CREATE UNIQUE INDEX "assignment_submissions_assignment_id_enrollment_id_attempt_number_key" ON "assignment_submissions"("assignment_id", "enrollment_id", "attempt_number");
CREATE INDEX "assignment_submissions_assignment_id_submitted_at_idx" ON "assignment_submissions"("assignment_id", "submitted_at");
CREATE INDEX "assignment_submissions_enrollment_id_submitted_at_idx" ON "assignment_submissions"("enrollment_id", "submitted_at");

ALTER TABLE "learning_materials" ADD CONSTRAINT "learning_materials_training_class_id_fkey" FOREIGN KEY ("training_class_id") REFERENCES "TrainingClass"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_materials" ADD CONSTRAINT "learning_materials_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_assignments" ADD CONSTRAINT "learning_assignments_training_class_id_fkey" FOREIGN KEY ("training_class_id") REFERENCES "TrainingClass"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_assignments" ADD CONSTRAINT "learning_assignments_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "class_assessments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "learning_assignments" ADD CONSTRAINT "learning_assignments_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "learning_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assignment_submissions" ADD CONSTRAINT "assignment_submissions_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
