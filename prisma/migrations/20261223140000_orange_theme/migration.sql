-- New default brand colour (orange theme). Agencies that never changed the old default move with it;
-- agencies that picked their own colour keep it.
ALTER TABLE "Organization" ALTER COLUMN "brandColor" SET DEFAULT '#c2410c';
UPDATE "Organization" SET "brandColor" = '#c2410c' WHERE lower("brandColor") = '#1d4ed8';
