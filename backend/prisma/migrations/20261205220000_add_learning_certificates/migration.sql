CREATE TABLE "learning_certificates" (
    "id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "verification_code" VARCHAR(36) NOT NULL,
    "issued_by_id" TEXT NOT NULL,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_certificates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "learning_certificates_enrollment_id_key" ON "learning_certificates"("enrollment_id");
CREATE UNIQUE INDEX "learning_certificates_verification_code_key" ON "learning_certificates"("verification_code");
CREATE INDEX "learning_certificates_issued_at_idx" ON "learning_certificates"("issued_at");

ALTER TABLE "learning_certificates" ADD CONSTRAINT "learning_certificates_enrollment_id_fkey"
    FOREIGN KEY ("enrollment_id") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "learning_certificates" ADD CONSTRAINT "learning_certificates_issued_by_id_fkey"
    FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
