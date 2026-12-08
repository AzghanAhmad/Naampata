-- Item versions (AP 4.8) and the paid-days ledger.
CREATE TYPE "ListingDaysType" AS ENUM ('BOUGHT', 'USED', 'PAUSED', 'ADDED_BACK', 'ADMIN_ADDED', 'ADMIN_REMOVED');

CREATE TABLE "ListingVersion" (
  "id" UUID NOT NULL,
  "listingId" UUID NOT NULL,
  "version" INTEGER NOT NULL,
  "snapshot" JSONB NOT NULL,
  "changedBy" UUID,
  "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ListingVersion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ListingVersion_listingId_version_key" ON "ListingVersion"("listingId", "version");
CREATE INDEX "ListingVersion_listingId_changedAt_idx" ON "ListingVersion"("listingId", "changedAt");
ALTER TABLE "ListingVersion" ADD CONSTRAINT "ListingVersion_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ListingDaysEntry" (
  "id" UUID NOT NULL,
  "listingId" UUID NOT NULL,
  "type" "ListingDaysType" NOT NULL,
  "days" INTEGER NOT NULL,
  "note" TEXT,
  "actorId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ListingDaysEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ListingDaysEntry_listingId_createdAt_idx" ON "ListingDaysEntry"("listingId", "createdAt");
ALTER TABLE "ListingDaysEntry" ADD CONSTRAINT "ListingDaysEntry_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: version 1 from the current row (idempotent through the unique key).
INSERT INTO "ListingVersion" ("id", "listingId", "version", "snapshot", "changedBy", "changedAt")
SELECT gen_random_uuid(), l."id", 1,
  jsonb_build_object('title', l."title", 'description', l."description", 'status', l."status", 'categoryId', l."categoryId",
    'reachLevel', l."reachLevel", 'reachPlace', l."reachPlace", 'reachCountries', to_jsonb(l."reachCountries"), 'reachCityOther', l."reachCityOther",
    'visibleFrom', l."visibleFrom", 'visibleUntil', l."visibleUntil", 'startsAt', l."startsAt", 'endsAt', l."endsAt",
    'searchTerms', to_jsonb(l."searchTerms"), 'details', l."details"),
  NULL, l."createdAt"
FROM "Listing" l
ON CONFLICT ("listingId", "version") DO NOTHING;

-- Opening balance from the old counters.
INSERT INTO "ListingDaysEntry" ("id", "listingId", "type", "days", "note", "createdAt")
SELECT gen_random_uuid(), l."id", 'BOUGHT', l."daysBought", 'Opening balance', l."createdAt" FROM "Listing" l WHERE l."daysBought" > 0;
INSERT INTO "ListingDaysEntry" ("id", "listingId", "type", "days", "note", "createdAt")
SELECT gen_random_uuid(), l."id", 'USED', l."daysUsed", 'Opening balance', l."createdAt" FROM "Listing" l WHERE l."daysUsed" > 0;
