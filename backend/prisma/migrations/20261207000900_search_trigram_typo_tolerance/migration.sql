-- Typo tolerance for search (S 4.3.9). Safe on hosts that do not allow the extension: the search code falls back
-- to its in-memory dictionary (Levenshtein) when pg_trgm is missing, so this migration never fails.
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_trgm is not available (%), search uses the in-memory fallback', SQLERRM;
END $$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
    CREATE INDEX IF NOT EXISTS "Business_name_trgm_idx" ON "Business" USING GIN (lower("name") gin_trgm_ops);
    CREATE INDEX IF NOT EXISTS "BusinessCategory_name_trgm_idx" ON "BusinessCategory" USING GIN (lower("name") gin_trgm_ops);
  END IF;
END $$;
