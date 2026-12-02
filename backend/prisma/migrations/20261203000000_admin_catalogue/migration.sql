-- CreateTable
CREATE TABLE "ListEntry" (
    "id" UUID NOT NULL,
    "listId" VARCHAR(40) NOT NULL,
    "value" VARCHAR(200) NOT NULL,
    "valueKey" VARCHAR(200) NOT NULL,
    "addedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ListEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminDocument" (
    "key" VARCHAR(80) NOT NULL,
    "value" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedById" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AdminDocument_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "RateLimitOverride" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "limitKey" VARCHAR(60) NOT NULL,
    "value" VARCHAR(60) NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "endedById" UUID,
    CONSTRAINT "RateLimitOverride_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ListEntry_listId_valueKey_key" ON "ListEntry"("listId", "valueKey");
CREATE INDEX "ListEntry_listId_createdAt_idx" ON "ListEntry"("listId", "createdAt");
CREATE INDEX "RateLimitOverride_userId_endedAt_idx" ON "RateLimitOverride"("userId", "endedAt");
CREATE INDEX "RateLimitOverride_endedAt_createdAt_idx" ON "RateLimitOverride"("endedAt", "createdAt");

-- AlterTable
ALTER TABLE "User" ADD COLUMN "requestsRestrictedAt" TIMESTAMP(3);
