-- Domain ownership proof for single sign-on, and background CSV imports. Additive only: safe while the old version is still running.
CREATE TABLE "SsoDomain" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "verifiedDomain" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "graceUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SsoDomain_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SsoDomain_verifiedDomain_key" ON "SsoDomain"("verifiedDomain");
CREATE UNIQUE INDEX "SsoDomain_organizationId_domain_key" ON "SsoDomain"("organizationId", "domain");
CREATE INDEX "SsoDomain_domain_idx" ON "SsoDomain"("domain");
ALTER TABLE "SsoDomain" ADD CONSTRAINT "SsoDomain_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Domains that are already configured keep working for 30 days, so nobody is locked out by this deploy.
INSERT INTO "SsoDomain" ("id", "organizationId", "domain", "token", "graceUntil")
SELECT gen_random_uuid()::text, o."id", lower(d.value), replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), CURRENT_TIMESTAMP + INTERVAL '30 days'
FROM "Organization" o
CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(o."sso"->'allowedDomains') = 'array' THEN o."sso"->'allowedDomains' ELSE '[]'::jsonb END) AS d(value)
WHERE d.value IS NOT NULL
ON CONFLICT DO NOTHING;

CREATE TABLE "LeadImport" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdById" TEXT,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "allConsented" BOOLEAN NOT NULL DEFAULT false,
    "totalRows" INTEGER NOT NULL,
    "nextRow" INTEGER NOT NULL DEFAULT 0,
    "created" INTEGER NOT NULL DEFAULT 0,
    "duplicates" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "LeadImport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LeadImport_organizationId_createdAt_idx" ON "LeadImport"("organizationId", "createdAt");
ALTER TABLE "LeadImport" ADD CONSTRAINT "LeadImport_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "LeadImportChunk" (
    "importId" TEXT NOT NULL,
    "startRow" INTEGER NOT NULL,
    "rows" JSONB NOT NULL,

    CONSTRAINT "LeadImportChunk_pkey" PRIMARY KEY ("importId", "startRow")
);
ALTER TABLE "LeadImportChunk" ADD CONSTRAINT "LeadImportChunk_importId_fkey" FOREIGN KEY ("importId") REFERENCES "LeadImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "LeadImportError" (
    "importId" TEXT NOT NULL,
    "row" INTEGER NOT NULL,
    "error" TEXT NOT NULL,

    CONSTRAINT "LeadImportError_pkey" PRIMARY KEY ("importId", "row")
);
ALTER TABLE "LeadImportError" ADD CONSTRAINT "LeadImportError_importId_fkey" FOREIGN KEY ("importId") REFERENCES "LeadImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
