-- Rulebook 3.2.1 / BL 8.4: there is no manual approval queue. The automatic check publishes.
-- 1) The REQUIRE_POST_APPROVAL setting no longer exists; remove it (and its history) so it cannot be read back.
DELETE FROM "SettingVersion" WHERE "key" = 'REQUIRE_POST_APPROVAL';
DELETE FROM "PlatformSetting" WHERE "key" = 'REQUIRE_POST_APPROVAL';

-- 2) Posts that were only waiting for a manual approval (PENDING with no automatic-check hold reason) go LIVE.
--    Posts held by an automatic check (heldReason set) stay PENDING for the Review Queue.
UPDATE "Listing" SET "status" = 'LIVE' WHERE "status" = 'PENDING' AND "heldReason" IS NULL;

-- 3) Businesses never wait for manual approval either; any legacy PENDING business goes LIVE.
UPDATE "Business" SET "status" = 'LIVE' WHERE "status" = 'PENDING';
