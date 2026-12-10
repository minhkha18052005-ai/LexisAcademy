-- Existing enrollments intentionally keep NULL until verified against historical records.
ALTER TABLE "Enrollment" ADD COLUMN "tuitionAtEnrollment" DECIMAL(12,2)
  CHECK ("tuitionAtEnrollment" >= 0);

CREATE TABLE "TuitionAdjustment" (
  "id" TEXT PRIMARY KEY,
  "requestKey" UUID NOT NULL UNIQUE,
  "enrollmentId" TEXT NOT NULL REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "actorId" TEXT NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "kind" VARCHAR(16) NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "reason" VARCHAR(300) NOT NULL CHECK (length(trim("reason")) > 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (("kind" = 'VERIFY' AND "amount" = 0) OR ("kind" = 'DISCOUNT' AND "amount" < 0))
);
CREATE INDEX "TuitionAdjustment_enrollmentId_createdAt_idx" ON "TuitionAdjustment"("enrollmentId","createdAt");
