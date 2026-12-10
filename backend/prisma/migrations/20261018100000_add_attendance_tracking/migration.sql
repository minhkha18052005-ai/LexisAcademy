CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');

CREATE TABLE "ClassSession" (
    "id" TEXT NOT NULL,
    "trainingClassId" TEXT NOT NULL,
    "sessionDate" DATE NOT NULL,
    "topic" VARCHAR(120),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClassSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AttendanceRecord" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "status" "AttendanceStatus",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceRecord_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ClassSession_trainingClassId_sessionDate_idx"
ON "ClassSession"("trainingClassId", "sessionDate");

CREATE UNIQUE INDEX "AttendanceRecord_sessionId_enrollmentId_key"
ON "AttendanceRecord"("sessionId", "enrollmentId");

CREATE INDEX "AttendanceRecord_enrollmentId_idx"
ON "AttendanceRecord"("enrollmentId");

ALTER TABLE "ClassSession"
ADD CONSTRAINT "ClassSession_trainingClassId_fkey"
FOREIGN KEY ("trainingClassId") REFERENCES "TrainingClass"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClassSession"
ADD CONSTRAINT "ClassSession_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "users"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AttendanceRecord"
ADD CONSTRAINT "AttendanceRecord_sessionId_fkey"
FOREIGN KEY ("sessionId") REFERENCES "ClassSession"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AttendanceRecord"
ADD CONSTRAINT "AttendanceRecord_enrollmentId_fkey"
FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
