CREATE TYPE "NotificationType" AS ENUM (
  'ENROLLMENT_REQUESTED',
  'ENROLLMENT_CONFIRMED',
  'ENROLLMENT_REJECTED',
  'ENROLLMENT_CANCELLED',
  'PAYMENT_REQUESTED',
  'PAYMENT_RECORDED',
  'ATTENDANCE_UPDATED',
  'GRADE_UPDATED',
  'CLASS_ASSIGNMENT_UPDATED'
);

CREATE TYPE "NotificationSource" AS ENUM (
  'ENROLLMENT',
  'PAYMENT',
  'ATTENDANCE',
  'GRADE',
  'TRAINING_CLASS'
);

CREATE TABLE "notifications" (
  "id" TEXT NOT NULL,
  "recipient_id" TEXT NOT NULL,
  "type" "NotificationType" NOT NULL,
  "source_type" "NotificationSource" NOT NULL,
  "source_id" VARCHAR(64) NOT NULL,
  "dedupe_key" VARCHAR(160) NOT NULL,
  "title" VARCHAR(120) NOT NULL,
  "message" VARCHAR(500) NOT NULL,
  "href" VARCHAR(120),
  "read_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notification_preferences" (
  "user_id" TEXT NOT NULL,
  "type" "NotificationType" NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("user_id", "type")
);

CREATE UNIQUE INDEX "notifications_recipient_id_dedupe_key_key"
  ON "notifications"("recipient_id", "dedupe_key");

CREATE INDEX "notifications_recipient_id_created_at_id_idx"
  ON "notifications"("recipient_id", "created_at", "id");

CREATE INDEX "notifications_recipient_id_read_at_created_at_idx"
  ON "notifications"("recipient_id", "read_at", "created_at");

ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_recipient_id_fkey"
  FOREIGN KEY ("recipient_id") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notification_preferences"
  ADD CONSTRAINT "notification_preferences_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
