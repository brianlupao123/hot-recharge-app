-- Only roll back quota persistence. An application downgrade must never
-- discard a financial journal, its immutability triggers or the offsets.
SET LOCAL search_path = hot_ledger, public;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'hot_ledger'
      AND c.relname = 'rate_limit_buckets'
      AND c.relpersistence = 'u'
  ) THEN
    ALTER TABLE hot_ledger.rate_limit_buckets SET LOGGED;
  END IF;
END $$;
