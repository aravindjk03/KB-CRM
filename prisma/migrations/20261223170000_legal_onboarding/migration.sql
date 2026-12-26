-- Guided first-login tour and evidence of accepting the legal documents. Additive only: safe while the old version is still running.
ALTER TABLE "User" ADD COLUMN "onboarding" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN "termsAcceptedAt" TIMESTAMP(3),
ADD COLUMN "termsVersion" TEXT;

CREATE TABLE "LegalAcceptance" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userEmail" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "documents" TEXT[],
    "method" TEXT NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LegalAcceptance_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LegalAcceptance_organizationId_createdAt_idx" ON "LegalAcceptance"("organizationId", "createdAt");
CREATE INDEX "LegalAcceptance_userId_idx" ON "LegalAcceptance"("userId");
-- organizationId is deliberately not a foreign key: the evidence must outlive the workspace.
