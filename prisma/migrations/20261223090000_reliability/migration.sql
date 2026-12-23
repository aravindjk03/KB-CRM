-- Reliability pass (23 Dec 2026). Purely additive: new nullable/defaulted columns and indexes.

-- Job queue leases + priorities
ALTER TABLE "Job" ADD COLUMN "priority" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Job" ADD COLUMN "lockedUntil" TIMESTAMP(3);
CREATE INDEX "Job_status_priority_runAt_idx" ON "Job"("status", "priority", "runAt");
CREATE INDEX "Job_status_lockedUntil_idx" ON "Job"("status", "lockedUntil");

-- Inbound webhook idempotency: keep the earliest row per provider id, clear the id on later duplicates
UPDATE "Message" m SET "providerId" = NULL
WHERE m."providerId" IS NOT NULL AND EXISTS (
  SELECT 1 FROM "Message" o
  WHERE o."organizationId" = m."organizationId" AND o."providerId" = m."providerId"
    AND (o."createdAt" < m."createdAt" OR (o."createdAt" = m."createdAt" AND o."id" < m."id"))
);
CREATE UNIQUE INDEX "Message_organizationId_providerId_key" ON "Message"("organizationId", "providerId");

-- Hot foreign-key paths
CREATE INDEX "SiteVisit_leadId_scheduledAt_idx" ON "SiteVisit"("leadId", "scheduledAt");
CREATE INDEX "Task_leadId_idx" ON "Task"("leadId");
CREATE INDEX "Call_leadId_idx" ON "Call"("leadId");
CREATE INDEX "Message_to_createdAt_idx" ON "Message"("to", "createdAt");

-- Explicit close date (retention / anniversaries no longer keyed on updatedAt)
ALTER TABLE "Lead" ADD COLUMN "closedAt" TIMESTAMP(3);
UPDATE "Lead" SET "closedAt" = "updatedAt" WHERE "stage" IN ('CLOSED_WON', 'CLOSED_LOST') AND "closedAt" IS NULL;
