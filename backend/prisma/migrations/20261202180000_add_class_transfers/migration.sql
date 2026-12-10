ALTER TYPE "EnrollmentStatus" ADD VALUE 'TRANSFERRED';
ALTER TYPE "NotificationType" ADD VALUE 'CLASS_TRANSFER_REQUESTED';
ALTER TYPE "NotificationType" ADD VALUE 'CLASS_TRANSFER_DECIDED';
ALTER TYPE "NotificationSource" ADD VALUE 'CLASS_TRANSFER';

CREATE TYPE "ClassTransferStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
CREATE TYPE "ClassTransferAction" AS ENUM ('CREATED', 'APPROVED', 'REJECTED', 'CANCELLED');

CREATE TABLE "class_transfer_requests" (
  "id" TEXT NOT NULL,
  "source_enrollment_id" TEXT NOT NULL,
  "target_class_id" TEXT NOT NULL,
  "requester_id" TEXT NOT NULL,
  "status" "ClassTransferStatus" NOT NULL DEFAULT 'PENDING',
  "reason" VARCHAR(500) NOT NULL,
  "decision_note" VARCHAR(500),
  "equivalence_reviewed" BOOLEAN NOT NULL DEFAULT false,
  "tuition_review_note" VARCHAR(500),
  "decided_by_id" TEXT,
  "decided_at" TIMESTAMP(3),
  "resulting_enrollment_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "class_transfer_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "class_transfer_requests_source_enrollment_id_fkey"
    FOREIGN KEY ("source_enrollment_id") REFERENCES "Enrollment"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "class_transfer_requests_target_class_id_fkey"
    FOREIGN KEY ("target_class_id") REFERENCES "TrainingClass"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "class_transfer_requests_requester_id_fkey"
    FOREIGN KEY ("requester_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "class_transfer_requests_decided_by_id_fkey"
    FOREIGN KEY ("decided_by_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "class_transfer_requests_resulting_enrollment_id_fkey"
    FOREIGN KEY ("resulting_enrollment_id") REFERENCES "Enrollment"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "class_transfer_requests_resulting_enrollment_id_key"
  ON "class_transfer_requests"("resulting_enrollment_id");
CREATE UNIQUE INDEX "class_transfer_requests_one_pending_per_source"
  ON "class_transfer_requests"("source_enrollment_id") WHERE "status" = 'PENDING';
CREATE INDEX "class_transfer_requests_source_enrollment_id_created_at_id_idx"
  ON "class_transfer_requests"("source_enrollment_id", "created_at", "id");
CREATE INDEX "class_transfer_requests_status_created_at_id_idx"
  ON "class_transfer_requests"("status", "created_at", "id");
CREATE INDEX "class_transfer_requests_requester_id_created_at_id_idx"
  ON "class_transfer_requests"("requester_id", "created_at", "id");

CREATE TABLE "class_transfer_history" (
  "id" TEXT NOT NULL,
  "request_id" TEXT NOT NULL,
  "actor_id" TEXT,
  "action" "ClassTransferAction" NOT NULL,
  "note" VARCHAR(500),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "class_transfer_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "class_transfer_history_request_id_fkey"
    FOREIGN KEY ("request_id") REFERENCES "class_transfer_requests"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "class_transfer_history_actor_id_fkey"
    FOREIGN KEY ("actor_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "class_transfer_history_request_id_created_at_id_idx"
  ON "class_transfer_history"("request_id", "created_at", "id");
