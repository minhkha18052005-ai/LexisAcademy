ALTER TABLE "ClassSession"
  ADD COLUMN IF NOT EXISTS "check_in_status" VARCHAR(16),
  ADD COLUMN IF NOT EXISTS "check_in_code" VARCHAR(12),
  ADD COLUMN IF NOT EXISTS "check_in_opened_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "check_in_on_time_until" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "check_in_expires_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "ClassSession_check_in_status_check_in_code_idx"
  ON "ClassSession"("check_in_status", "check_in_code");
