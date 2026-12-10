-- Add an optional teacher assignment without changing existing class rows.
ALTER TABLE "TrainingClass" ADD COLUMN "teacherId" TEXT;

CREATE INDEX "TrainingClass_teacherId_idx" ON "TrainingClass"("teacherId");

ALTER TABLE "TrainingClass"
ADD CONSTRAINT "TrainingClass_teacherId_fkey"
FOREIGN KEY ("teacherId") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
