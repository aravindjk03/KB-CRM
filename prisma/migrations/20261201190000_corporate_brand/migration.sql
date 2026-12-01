ALTER TABLE "Organization" ALTER COLUMN "brandColor" SET DEFAULT '#1d4ed8';
UPDATE "Organization" SET "brandColor" = '#1d4ed8' WHERE "brandColor" = '#4f46e5';
