-- Add a retained waitlist state without rewriting any existing enrollment.
ALTER TYPE "EnrollmentStatus" ADD VALUE 'WAITLISTED';

-- Supports FIFO scans by class and status. No existing rows are changed.
CREATE INDEX "Enrollment_class_status_queue_idx"
ON "Enrollment" ("trainingClassId", "status", "enrolledAt", "id");
