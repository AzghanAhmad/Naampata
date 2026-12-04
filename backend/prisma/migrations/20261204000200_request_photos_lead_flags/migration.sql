-- Optional photos on a Request, plus the lead flags the Requests page uses (wider match, unread).
ALTER TABLE "ConsumerRequest" ADD COLUMN "photos" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "RequestMatch" ADD COLUMN "wider" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "RequestMatch" ADD COLUMN "seenAt" TIMESTAMP(3);
-- Leads delivered before this change count as already seen, so the unread badge only counts new ones.
UPDATE "RequestMatch" SET "seenAt" = "createdAt";
-- Open requests that matched nobody (or were created before matching ran) are matched again on the next start-up.
UPDATE "ConsumerRequest" SET "matchedAt" = NULL WHERE "status" = 'OPEN' AND "matchedCount" = 0;
CREATE INDEX "RequestMatch_businessId_seenAt_idx" ON "RequestMatch"("businessId", "seenAt");
