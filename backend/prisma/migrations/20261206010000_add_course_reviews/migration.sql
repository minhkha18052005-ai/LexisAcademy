CREATE TABLE "course_reviews" (
  "id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "rating" SMALLINT NOT NULL,
  "comment" VARCHAR(2000),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "course_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "course_reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5),
  CONSTRAINT "course_reviews_enrollment_id_key" UNIQUE ("enrollment_id")
);

CREATE INDEX "course_reviews_created_at_id_idx"
  ON "course_reviews"("created_at", "id");

ALTER TABLE "course_reviews" ADD CONSTRAINT "course_reviews_enrollment_id_fkey"
  FOREIGN KEY ("enrollment_id") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
