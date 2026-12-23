-- Rolling the app back to 007 must keep both legs and the PIN cleanup.
-- The trigger also books offsets for older application writers.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM hot_ledger.ledger_entries) THEN
    RAISE EXCEPTION 'Populated financial journal. Roll back application code only.';
  END IF;
END $$;
DROP FUNCTION IF EXISTS hot_ledger.journal_issues();
DROP VIEW IF EXISTS hot_ledger.ledger_postings;
DROP TRIGGER IF EXISTS post_offset ON hot_ledger.ledger_entries;
DROP FUNCTION IF EXISTS hot_ledger.post_offset();
DROP TABLE IF EXISTS hot_ledger.ledger_offsets;
DROP FUNCTION IF EXISTS hot_ledger.counter_account(text);
