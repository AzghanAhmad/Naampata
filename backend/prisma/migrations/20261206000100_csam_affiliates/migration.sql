-- User reports about child safety feed the CSAM queue.
ALTER TYPE "ReportReason" ADD VALUE IF NOT EXISTS 'CHILD_SAFETY';

CREATE TYPE "CsamSource" AS ENUM ('SCAN', 'REPORT');
CREATE TYPE "CsamStatus" AS ENUM ('OPEN', 'CONFIRMED', 'CLEARED');
CREATE TYPE "AffiliateStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED');
CREATE TYPE "AffiliatePayoutStatus" AS ENUM ('PENDING', 'HELD', 'PAID');

CREATE TABLE "CsamCase" (
  "id" UUID NOT NULL,
  "source" "CsamSource" NOT NULL,
  "status" "CsamStatus" NOT NULL DEFAULT 'OPEN',
  "listingId" UUID,
  "businessId" UUID,
  "imageUrl" TEXT,
  "reportId" UUID,
  "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decidedById" UUID,
  "decidedAt" TIMESTAMP(3),
  "note" TEXT,
  "escalationNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CsamCase_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CsamCase_reportId_key" ON "CsamCase"("reportId");
CREATE INDEX "CsamCase_status_detectedAt_idx" ON "CsamCase"("status", "detectedAt");

CREATE TABLE "Affiliate" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "status" "AffiliateStatus" NOT NULL DEFAULT 'PENDING',
  "signups" INTEGER NOT NULL DEFAULT 0,
  "referredBusinesses" INTEGER NOT NULL DEFAULT 0,
  "earned" INTEGER NOT NULL DEFAULT 0,
  "statusNote" TEXT,
  "decidedById" UUID,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Affiliate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Affiliate_userId_key" ON "Affiliate"("userId");
CREATE UNIQUE INDEX "Affiliate_code_key" ON "Affiliate"("code");
CREATE INDEX "Affiliate_status_idx" ON "Affiliate"("status");
ALTER TABLE "Affiliate" ADD CONSTRAINT "Affiliate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AffiliatePayout" (
  "id" UUID NOT NULL,
  "affiliateId" UUID NOT NULL,
  "month" TEXT NOT NULL,
  "gross" INTEGER NOT NULL,
  "status" "AffiliatePayoutStatus" NOT NULL DEFAULT 'PENDING',
  "holdReason" TEXT,
  "bankReference" TEXT,
  "paidAt" TIMESTAMP(3),
  "paidById" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AffiliatePayout_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AffiliatePayout_affiliateId_month_key" ON "AffiliatePayout"("affiliateId", "month");
CREATE INDEX "AffiliatePayout_status_month_idx" ON "AffiliatePayout"("status", "month");
ALTER TABLE "AffiliatePayout" ADD CONSTRAINT "AffiliatePayout_affiliateId_fkey" FOREIGN KEY ("affiliateId") REFERENCES "Affiliate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
