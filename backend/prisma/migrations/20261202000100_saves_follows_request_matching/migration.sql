-- AlterTable
ALTER TABLE "ConsumerRequest"
  ADD COLUMN "scope" TEXT NOT NULL DEFAULT 'LOCAL',
  ADD COLUMN "categoryIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "cityIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "radiusKm" INTEGER,
  ADD COLUMN "matchedCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "responseCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "matchedAt" TIMESTAMP(3),
  ADD COLUMN "expiresAt" TIMESTAMP(3);

-- Requests posted before matching existed: expire a week after posting and match them on the next restart.
UPDATE "ConsumerRequest" SET "expiresAt" = "createdAt" + INTERVAL '7 days';

-- CreateTable
CREATE TABLE "RequestMatch" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'NEW',
    "threadId" UUID,
    "distanceKm" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RequestMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedItem" (
    "userId" UUID NOT NULL,
    "targetType" VARCHAR(10) NOT NULL,
    "targetId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SavedItem_pkey" PRIMARY KEY ("userId","targetType","targetId")
);

-- CreateTable
CREATE TABLE "BusinessFollow" (
    "userId" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BusinessFollow_pkey" PRIMARY KEY ("userId","businessId")
);

-- CreateIndex
CREATE UNIQUE INDEX "RequestMatch_requestId_businessId_key" ON "RequestMatch"("requestId", "businessId");
CREATE INDEX "RequestMatch_businessId_state_createdAt_idx" ON "RequestMatch"("businessId", "state", "createdAt");
CREATE INDEX "SavedItem_targetType_targetId_idx" ON "SavedItem"("targetType", "targetId");
CREATE INDEX "SavedItem_userId_createdAt_idx" ON "SavedItem"("userId", "createdAt");
CREATE INDEX "BusinessFollow_businessId_createdAt_idx" ON "BusinessFollow"("businessId", "createdAt");

-- AddForeignKey
ALTER TABLE "RequestMatch" ADD CONSTRAINT "RequestMatch_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsumerRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
