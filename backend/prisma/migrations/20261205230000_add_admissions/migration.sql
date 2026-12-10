CREATE TYPE "AdmissionLeadStatus" AS ENUM (
  'NEW',
  'CONTACTED',
  'TRIAL_SCHEDULED',
  'TRIAL_COMPLETED',
  'PLACEMENT_ASSESSED',
  'ENROLLMENT_PENDING',
  'ENROLLED',
  'LOST'
);

CREATE TYPE "AdmissionActivityType" AS ENUM (
  'CONSULTATION',
  'TRIAL_SCHEDULED',
  'TRIAL_COMPLETED',
  'PLACEMENT_ASSESSED',
  'NOTE',
  'ENROLLMENT_LINKED'
);

CREATE TABLE "admission_leads" (
  "id" TEXT NOT NULL,
  "full_name" VARCHAR(150) NOT NULL,
  "email" VARCHAR(254),
  "phone" VARCHAR(30),
  "guardian_name" VARCHAR(150),
  "guardian_phone" VARCHAR(30),
  "source" VARCHAR(80),
  "desired_level" VARCHAR(50),
  "status" "AdmissionLeadStatus" NOT NULL DEFAULT 'NEW',
  "consultation_at" TIMESTAMP(3),
  "trial_at" TIMESTAMP(3),
  "trial_class_id" TEXT,
  "placement_level" VARCHAR(50),
  "placement_notes" VARCHAR(1000),
  "closed_reason" VARCHAR(500),
  "interest_course_id" TEXT,
  "linked_enrollment_id" TEXT,
  "created_by_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "admission_leads_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "admission_lead_activities" (
  "id" TEXT NOT NULL,
  "lead_id" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "type" "AdmissionActivityType" NOT NULL,
  "details" VARCHAR(2000) NOT NULL,
  "scheduled_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "admission_lead_activities_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "admission_leads_linked_enrollment_id_key" ON "admission_leads"("linked_enrollment_id");
CREATE INDEX "admission_leads_status_updated_at_id_idx" ON "admission_leads"("status", "updated_at", "id");
CREATE INDEX "admission_leads_email_idx" ON "admission_leads"("email");
CREATE INDEX "admission_leads_phone_idx" ON "admission_leads"("phone");
CREATE INDEX "admission_leads_interest_course_id_status_idx" ON "admission_leads"("interest_course_id", "status");
CREATE INDEX "admission_lead_activities_lead_id_created_at_id_idx" ON "admission_lead_activities"("lead_id", "created_at", "id");

ALTER TABLE "admission_leads" ADD CONSTRAINT "admission_leads_trial_class_id_fkey"
  FOREIGN KEY ("trial_class_id") REFERENCES "TrainingClass"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "admission_leads" ADD CONSTRAINT "admission_leads_interest_course_id_fkey"
  FOREIGN KEY ("interest_course_id") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "admission_leads" ADD CONSTRAINT "admission_leads_linked_enrollment_id_fkey"
  FOREIGN KEY ("linked_enrollment_id") REFERENCES "Enrollment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "admission_leads" ADD CONSTRAINT "admission_leads_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "admission_lead_activities" ADD CONSTRAINT "admission_lead_activities_lead_id_fkey"
  FOREIGN KEY ("lead_id") REFERENCES "admission_leads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "admission_lead_activities" ADD CONSTRAINT "admission_lead_activities_actor_id_fkey"
  FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
