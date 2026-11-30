-- Listings no longer wait for approval: any business still PENDING goes LIVE.
UPDATE "Business"
SET "status" = 'LIVE', "approvedAt" = COALESCE("approvedAt", now()), "publishedAt" = COALESCE("publishedAt", now())
WHERE "status" = 'PENDING';
