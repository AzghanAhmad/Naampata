-- BL 9.26: when a business first answered a Request lead, plus an index for the 30-day lead window.
ALTER TABLE "RequestMatch" ADD COLUMN "respondedAt" TIMESTAMP(3);
UPDATE "RequestMatch" rm SET "respondedAt" = (
  SELECT MIN(m."createdAt") FROM "ChatMessage" m WHERE m."threadId" = rm."threadId" AND m."fromBusiness" AND m."createdAt" >= rm."createdAt"
) WHERE rm."state" = 'RESPONDED' AND rm."threadId" IS NOT NULL;
CREATE INDEX "RequestMatch_businessId_createdAt_idx" ON "RequestMatch"("businessId", "createdAt");
