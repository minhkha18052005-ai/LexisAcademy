CREATE TABLE "rooms" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 20,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "rooms_code_key" ON "rooms"("code");
CREATE UNIQUE INDEX "rooms_name_lower_key" ON "rooms"(lower("name"));
CREATE INDEX "rooms_is_active_name_idx" ON "rooms"("is_active", "name");

ALTER TABLE "TrainingClass" ADD COLUMN "room_id" TEXT;

INSERT INTO "rooms" ("id", "code", "name", "capacity", "is_active", "created_at", "updated_at")
SELECT
  'legacy-' || substr(md5(lower(btrim("roomName"))), 1, 24),
  'LEGACY-' || upper(substr(md5(lower(btrim("roomName"))), 1, 10)),
  btrim("roomName"),
  20,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM (
  SELECT DISTINCT ON (lower(btrim("roomName"))) "roomName"
  FROM "TrainingClass"
  WHERE "roomName" IS NOT NULL AND length(btrim("roomName")) > 0
  ORDER BY lower(btrim("roomName")), btrim("roomName")
) AS legacy_rooms
ON CONFLICT DO NOTHING;

UPDATE "TrainingClass" AS training_class
SET "room_id" = room."id"
FROM "rooms" AS room
WHERE training_class."room_id" IS NULL
  AND training_class."roomName" IS NOT NULL
  AND lower(btrim(training_class."roomName")) = lower(room."name");

CREATE INDEX "TrainingClass_room_id_idx" ON "TrainingClass"("room_id");
ALTER TABLE "TrainingClass"
  ADD CONSTRAINT "TrainingClass_room_id_fkey"
  FOREIGN KEY ("room_id") REFERENCES "rooms"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
