-- Account detail (AP 4.6): plan source, violations, admin notes, store purchases, sign-in links, referral code.
CREATE TYPE "PlanSource" AS ENUM ('STORE', 'TEST_SWITCH', 'SEED');
CREATE TYPE "ViolationKind" AS ENUM ('WARNING', 'STRIKE', 'BAN');

ALTER TABLE "Business" ADD COLUMN "planSource" "PlanSource", ADD COLUMN "planSourceRef" TEXT;
ALTER TABLE "User" ADD COLUMN "googleLinkedAt" TIMESTAMP(3), ADD COLUMN "appleLinkedAt" TIMESTAMP(3), ADD COLUMN "referredByCode" TEXT;

-- Existing Paid businesses: a BUSINESS_PLAN_CHANGED audit row means the free test switch set it, otherwise it came from seed data.
UPDATE "Business" b SET "planSource" = CASE
  WHEN EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."action" = 'BUSINESS_PLAN_CHANGED' AND a."resourceId" = b."id"::text) THEN 'TEST_SWITCH'::"PlanSource"
  ELSE 'SEED'::"PlanSource" END
WHERE b."plan" = 'PAID';

CREATE TABLE "Violation" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "kind" "ViolationKind" NOT NULL DEFAULT 'WARNING',
  "reason" TEXT NOT NULL,
  "reportId" UUID,
  "targetType" "ReportTargetType",
  "targetId" UUID,
  "recordedById" UUID,
  "confirmedAt" TIMESTAMP(3),
  "confirmedById" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Violation_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Violation_userId_createdAt_idx" ON "Violation"("userId", "createdAt");
CREATE INDEX "Violation_kind_confirmedAt_idx" ON "Violation"("kind", "confirmedAt");
ALTER TABLE "Violation" ADD CONSTRAINT "Violation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AdminNote" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "authorId" UUID NOT NULL,
  "authorName" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminNote_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AdminNote_userId_createdAt_idx" ON "AdminNote"("userId", "createdAt");
ALTER TABLE "AdminNote" ADD CONSTRAINT "AdminNote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "StorePurchase" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "businessId" UUID,
  "store" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "amountMinor" INTEGER NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'VERIFIED',
  "purchasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StorePurchase_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "StorePurchase_userId_purchasedAt_idx" ON "StorePurchase"("userId", "purchasedAt");
CREATE INDEX "StorePurchase_businessId_idx" ON "StorePurchase"("businessId");
ALTER TABLE "StorePurchase" ADD CONSTRAINT "StorePurchase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
