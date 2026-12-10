-- Preserve legacy duplicate sessions and their attendance records. A normal
-- unique index cannot be added until those rows have been reviewed manually.
-- The trigger serializes writes on the parent class and rejects future keys
-- that already exist, without changing historical rows.
BEGIN;

CREATE OR REPLACE FUNCTION "prevent_duplicate_class_session_date"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    PERFORM "id"
    FROM "TrainingClass"
    WHERE "id" = NEW."trainingClassId"
    FOR UPDATE;

    IF EXISTS (
        SELECT 1
        FROM "ClassSession"
        WHERE "trainingClassId" = NEW."trainingClassId"
          AND "sessionDate" = NEW."sessionDate"
          AND "id" IS DISTINCT FROM NEW."id"
    ) THEN
        RAISE EXCEPTION 'Class already has a session on this date'
            USING ERRCODE = '23505',
                  CONSTRAINT = 'ClassSession_trainingClassId_sessionDate_key';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER "ClassSession_prevent_duplicate_class_date"
BEFORE INSERT OR UPDATE OF "trainingClassId", "sessionDate"
ON "ClassSession"
FOR EACH ROW
EXECUTE FUNCTION "prevent_duplicate_class_session_date"();

COMMIT;
