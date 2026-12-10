CREATE TYPE "SupportTicketStatus" AS ENUM (
  'OPEN',
  'IN_PROGRESS',
  'WAITING_ON_USER',
  'RESOLVED',
  'CLOSED'
);

CREATE TYPE "SupportTicketCategory" AS ENUM (
  'ACCOUNT',
  'TRAINING',
  'CLASS_SCHEDULE',
  'ATTENDANCE',
  'PAYMENT',
  'LEARNING',
  'OTHER'
);

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'SUPPORT_TICKET_CREATED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'SUPPORT_TICKET_UPDATED';
ALTER TYPE "NotificationSource" ADD VALUE IF NOT EXISTS 'SUPPORT_TICKET';

CREATE TABLE "support_tickets" (
  "id" TEXT NOT NULL,
  "subject" VARCHAR(160) NOT NULL,
  "category" "SupportTicketCategory" NOT NULL,
  "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
  "requester_id" TEXT NOT NULL,
  "assignee_id" TEXT,
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_ticket_messages" (
  "id" TEXT NOT NULL,
  "ticket_id" TEXT NOT NULL,
  "sender_id" TEXT NOT NULL,
  "body" VARCHAR(5000) NOT NULL,
  "is_internal" BOOLEAN NOT NULL DEFAULT false,
  "is_system_event" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_ticket_messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "support_tickets_requester_id_updated_at_id_idx"
  ON "support_tickets"("requester_id", "updated_at", "id");
CREATE INDEX "support_tickets_status_updated_at_id_idx"
  ON "support_tickets"("status", "updated_at", "id");
CREATE INDEX "support_ticket_messages_ticket_id_created_at_id_idx"
  ON "support_ticket_messages"("ticket_id", "created_at", "id");

ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_requester_id_fkey"
  FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_assignee_id_fkey"
  FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "support_ticket_messages" ADD CONSTRAINT "support_ticket_messages_ticket_id_fkey"
  FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "support_ticket_messages" ADD CONSTRAINT "support_ticket_messages_sender_id_fkey"
  FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
