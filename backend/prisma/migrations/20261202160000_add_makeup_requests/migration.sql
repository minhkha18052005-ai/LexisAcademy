ALTER TYPE "NotificationType" ADD VALUE 'MAKEUP_REQUESTED';
ALTER TYPE "NotificationType" ADD VALUE 'MAKEUP_DECIDED';
ALTER TYPE "NotificationType" ADD VALUE 'MAKEUP_COMPLETED';
ALTER TYPE "NotificationSource" ADD VALUE 'MAKEUP_REQUEST';

CREATE TYPE "MakeupRequestStatus" AS ENUM (
  'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED'
);
CREATE TYPE "MakeupRequestAction" AS ENUM (
  'CREATED', 'APPROVED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'COMPLETED'
);

CREATE TABLE "makeup_requests" (
  "id" TEXT NOT NULL,
  "source_session_id" TEXT NOT NULL,
  "source_attendance_record_id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "target_session_id" TEXT NOT NULL,
  "requester_id" TEXT NOT NULL,
  "status" "MakeupRequestStatus" NOT NULL DEFAULT 'PENDING',
  "reason" VARCHAR(500) NOT NULL,
  "decision_note" VARCHAR(500),
  "exception_reason" VARCHAR(500),
  "decided_by_id" TEXT,
  "decided_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "makeup_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "makeup_requests_source_session_id_fkey"
    FOREIGN KEY ("source_session_id") REFERENCES "ClassSession"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "makeup_requests_source_attendance_record_id_fkey"
    FOREIGN KEY ("source_attendance_record_id") REFERENCES "AttendanceRecord"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "makeup_requests_enrollment_id_fkey"
    FOREIGN KEY ("enrollment_id") REFERENCES "Enrollment"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "makeup_requests_target_session_id_fkey"
    FOREIGN KEY ("target_session_id") REFERENCES "ClassSession"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "makeup_requests_requester_id_fkey"
    FOREIGN KEY ("requester_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "makeup_requests_decided_by_id_fkey"
    FOREIGN KEY ("decided_by_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "makeup_requests_source_session_id_enrollment_id_target_session_id_key"
  ON "makeup_requests"("source_session_id", "enrollment_id", "target_session_id");
CREATE INDEX "makeup_requests_source_attendance_record_id_idx"
  ON "makeup_requests"("source_attendance_record_id");
CREATE INDEX "makeup_requests_status_created_at_id_idx"
  ON "makeup_requests"("status", "created_at", "id");
CREATE INDEX "makeup_requests_enrollment_id_created_at_id_idx"
  ON "makeup_requests"("enrollment_id", "created_at", "id");
CREATE INDEX "makeup_requests_target_session_id_status_idx"
  ON "makeup_requests"("target_session_id", "status");

CREATE TABLE "makeup_attendance" (
  "id" TEXT NOT NULL,
  "request_id" TEXT NOT NULL,
  "source_attendance_record_id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "target_session_id" TEXT NOT NULL,
  "status" "AttendanceStatus" NOT NULL,
  "recorded_by_id" TEXT NOT NULL,
  "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "makeup_attendance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "makeup_attendance_request_id_fkey"
    FOREIGN KEY ("request_id") REFERENCES "makeup_requests"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "makeup_attendance_source_attendance_record_id_fkey"
    FOREIGN KEY ("source_attendance_record_id") REFERENCES "AttendanceRecord"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "makeup_attendance_enrollment_id_fkey"
    FOREIGN KEY ("enrollment_id") REFERENCES "Enrollment"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "makeup_attendance_target_session_id_fkey"
    FOREIGN KEY ("target_session_id") REFERENCES "ClassSession"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "makeup_attendance_recorded_by_id_fkey"
    FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "makeup_attendance_request_id_key" ON "makeup_attendance"("request_id");
CREATE UNIQUE INDEX "makeup_attendance_source_attendance_record_id_key"
  ON "makeup_attendance"("source_attendance_record_id");
CREATE INDEX "makeup_attendance_enrollment_id_recorded_at_idx"
  ON "makeup_attendance"("enrollment_id", "recorded_at");
CREATE INDEX "makeup_attendance_target_session_id_recorded_at_idx"
  ON "makeup_attendance"("target_session_id", "recorded_at");

CREATE TABLE "makeup_request_history" (
  "id" TEXT NOT NULL,
  "request_id" TEXT NOT NULL,
  "actor_id" TEXT,
  "action" "MakeupRequestAction" NOT NULL,
  "note" VARCHAR(500),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "makeup_request_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "makeup_request_history_request_id_fkey"
    FOREIGN KEY ("request_id") REFERENCES "makeup_requests"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "makeup_request_history_actor_id_fkey"
    FOREIGN KEY ("actor_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "makeup_request_history_request_id_created_at_id_idx"
  ON "makeup_request_history"("request_id", "created_at", "id");
