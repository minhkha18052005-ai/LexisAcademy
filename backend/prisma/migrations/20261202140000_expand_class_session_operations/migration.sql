BEGIN;

CREATE TYPE "ClassSessionStatus" AS ENUM (
  'SCHEDULED',
  'RESCHEDULED',
  'POSTPONED',
  'CANCELLED',
  'COMPLETED'
);

CREATE TYPE "ClassSessionType" AS ENUM ('REGULAR', 'SUPPLEMENTAL', 'MAKEUP');

CREATE TYPE "ClassSessionChangeAction" AS ENUM (
  'CREATED',
  'UPDATED',
  'RESCHEDULED',
  'POSTPONED',
  'CANCELLED',
  'COMPLETED',
  'ADMIN_ADJUSTMENT'
);

CREATE TYPE "SessionChangeRequestType" AS ENUM (
  'RESCHEDULE',
  'CANCEL',
  'TEACHER_ABSENCE'
);

CREATE TYPE "SessionChangeRequestStatus" AS ENUM (
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED'
);

ALTER TYPE "NotificationType" ADD VALUE 'CLASS_SESSION_UPDATED';
ALTER TYPE "NotificationType" ADD VALUE 'CLASS_SESSION_CANCELLED';
ALTER TYPE "NotificationType" ADD VALUE 'SESSION_CHANGE_REQUESTED';
ALTER TYPE "NotificationType" ADD VALUE 'SESSION_CHANGE_DECIDED';
ALTER TYPE "NotificationSource" ADD VALUE 'CLASS_SESSION';
ALTER TYPE "NotificationSource" ADD VALUE 'SESSION_CHANGE_REQUEST';

ALTER TABLE "ClassSession"
  ADD COLUMN "recurrence_date" DATE,
  ADD COLUMN "starts_at" TIMESTAMP(3),
  ADD COLUMN "ends_at" TIMESTAMP(3),
  ADD COLUMN "status" "ClassSessionStatus" NOT NULL DEFAULT 'SCHEDULED',
  ADD COLUMN "session_type" "ClassSessionType" NOT NULL DEFAULT 'REGULAR',
  ADD COLUMN "teacher_id" TEXT,
  ADD COLUMN "room_id" TEXT;

ALTER TABLE "ClassSession"
  ADD CONSTRAINT "ClassSession_teacher_id_fkey"
    FOREIGN KEY ("teacher_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "ClassSession_room_id_fkey"
    FOREIGN KEY ("room_id") REFERENCES "rooms"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "ClassSession_sessionDate_status_idx"
  ON "ClassSession"("sessionDate", "status");
CREATE INDEX "ClassSession_teacher_id_sessionDate_idx"
  ON "ClassSession"("teacher_id", "sessionDate");
CREATE INDEX "ClassSession_room_id_sessionDate_idx"
  ON "ClassSession"("room_id", "sessionDate");
CREATE INDEX "ClassSession_recurrence_date_idx"
  ON "ClassSession"("recurrence_date");

CREATE TABLE "class_session_changes" (
  "id" TEXT NOT NULL,
  "session_id" TEXT NOT NULL,
  "actor_id" TEXT,
  "action" "ClassSessionChangeAction" NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "before_state" JSONB,
  "after_state" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "class_session_changes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "class_session_changes_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "ClassSession"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "class_session_changes_actor_id_fkey"
    FOREIGN KEY ("actor_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "class_session_changes_session_id_created_at_id_idx"
  ON "class_session_changes"("session_id", "created_at", "id");

CREATE TABLE "session_change_requests" (
  "id" TEXT NOT NULL,
  "session_id" TEXT NOT NULL,
  "requester_id" TEXT NOT NULL,
  "type" "SessionChangeRequestType" NOT NULL,
  "status" "SessionChangeRequestStatus" NOT NULL DEFAULT 'PENDING',
  "proposed_date" DATE,
  "proposed_start_time" VARCHAR(5),
  "proposed_end_time" VARCHAR(5),
  "reason" VARCHAR(500) NOT NULL,
  "decision_note" VARCHAR(500),
  "decided_by_id" TEXT,
  "decided_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "session_change_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "session_change_requests_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "ClassSession"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "session_change_requests_requester_id_fkey"
    FOREIGN KEY ("requester_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "session_change_requests_decided_by_id_fkey"
    FOREIGN KEY ("decided_by_id") REFERENCES "users"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "session_change_requests_status_created_at_id_idx"
  ON "session_change_requests"("status", "created_at", "id");
CREATE INDEX "session_change_requests_session_id_created_at_id_idx"
  ON "session_change_requests"("session_id", "created_at", "id");
CREATE INDEX "session_change_requests_requester_id_created_at_id_idx"
  ON "session_change_requests"("requester_id", "created_at", "id");

-- Permit only one active proposal per session while retaining all decided requests.
CREATE UNIQUE INDEX "session_change_requests_one_pending_per_session_key"
  ON "session_change_requests"("session_id")
  WHERE "status" = 'PENDING';

COMMIT;
