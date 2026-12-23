-- Rollback Migration 007: Restore LOGGED rate_limit_buckets and drop ledger_entries journal

SET LOCAL search_path = hot_ledger, public;

DROP TRIGGER IF EXISTS ledger_entry_no_truncate ON hot_ledger.ledger_entries;
DROP TRIGGER IF EXISTS ledger_entry_immutable ON hot_ledger.ledger_entries;
DROP TABLE IF EXISTS hot_ledger.ledger_entries;
DROP FUNCTION IF EXISTS hot_ledger.ledger_entry_immutable();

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
