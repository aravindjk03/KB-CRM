-- AlterTable
ALTER TABLE "ChannelPartner" ALTER COLUMN "portalToken" SET DEFAULT replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

-- AlterTable
ALTER TABLE "Lead" ALTER COLUMN "referralCode" SET DEFAULT replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

-- AlterTable
ALTER TABLE "PropertyOwner" ALTER COLUMN "portalToken" SET DEFAULT replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

-- CreateTable
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- Rotate existing guessable (cuid) portal tokens and referral codes to 256-bit random values.
UPDATE "ChannelPartner" SET "portalToken" = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
UPDATE "PropertyOwner" SET "portalToken" = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
UPDATE "Lead" SET "referralCode" = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
