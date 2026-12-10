ALTER TYPE "NotificationType" ADD VALUE 'LEAVE_REQUESTED';
ALTER TYPE "NotificationType" ADD VALUE 'LEAVE_APPROVED';
ALTER TYPE "NotificationType" ADD VALUE 'LEAVE_REJECTED';
ALTER TYPE "NotificationSource" ADD VALUE 'LEAVE_REQUEST';

CREATE TYPE "LeaveRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "leave_requests" (
  "id" TEXT NOT NULL,
  "session_id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "requester_id" TEXT NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "status" "LeaveRequestStatus" NOT NULL DEFAULT 'PENDING',
  "decision_note" VARCHAR(500),
  "decided_by_id" TEXT,
  "decided_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "leave_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "leave_requests_session_id_enrollment_id_key"
  ON "leave_requests"("session_id", "enrollment_id");
CREATE INDEX "leave_requests_status_created_at_id_idx"
  ON "leave_requests"("status", "created_at", "id");
CREATE INDEX "leave_requests_enrollment_id_created_at_id_idx"
  ON "leave_requests"("enrollment_id", "created_at", "id");

ALTER TABLE "leave_requests"
  ADD CONSTRAINT "leave_requests_session_id_fkey"
  FOREIGN KEY ("session_id") REFERENCES "ClassSession"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "leave_requests"
  ADD CONSTRAINT "leave_requests_enrollment_id_fkey"
  FOREIGN KEY ("enrollment_id") REFERENCES "Enrollment"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "leave_requests"
  ADD CONSTRAINT "leave_requests_requester_id_fkey"
  FOREIGN KEY ("requester_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "leave_requests"
  ADD CONSTRAINT "leave_requests_decided_by_id_fkey"
  FOREIGN KEY ("decided_by_id") REFERENCES "users"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
