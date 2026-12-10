ALTER TABLE "TrainingClass"
  ADD COLUMN "weekday" INTEGER,
  ADD COLUMN "startTime" VARCHAR(5),
  ADD COLUMN "endTime" VARCHAR(5),
  ADD COLUMN "roomName" VARCHAR(100);

ALTER TABLE "TrainingClass"
  ADD CONSTRAINT "TrainingClass_weekday_check"
    CHECK ("weekday" IS NULL OR "weekday" BETWEEN 1 AND 7),
  ADD CONSTRAINT "TrainingClass_schedule_complete_check"
    CHECK (
      ("weekday" IS NULL AND "startTime" IS NULL AND "endTime" IS NULL AND "roomName" IS NULL)
      OR
      ("weekday" IS NOT NULL AND "startTime" IS NOT NULL AND "endTime" IS NOT NULL AND "roomName" IS NOT NULL)
    ),
  ADD CONSTRAINT "TrainingClass_start_time_check"
    CHECK ("startTime" IS NULL OR "startTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  ADD CONSTRAINT "TrainingClass_end_time_check"
    CHECK ("endTime" IS NULL OR "endTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  ADD CONSTRAINT "TrainingClass_time_order_check"
    CHECK ("startTime" IS NULL OR "endTime" IS NULL OR "startTime" < "endTime"),
  ADD CONSTRAINT "TrainingClass_room_name_check"
    CHECK ("roomName" IS NULL OR length(btrim("roomName")) > 0);

CREATE INDEX "TrainingClass_weekday_startDate_endDate_idx"
  ON "TrainingClass"("weekday", "startDate", "endDate");
