-- Migration 007: UNLOGGED shared rate-limit buckets (WAL reduction on signed-in reads)
-- and immutable append-only double-entry financial journal (hot_ledger.ledger_entries).
-- Additive and reversible via 007_unlogged_quotas_and_ledger_journal.down.sql

SET LOCAL search_path = hot_ledger, public;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'hot_ledger'
      AND c.relname = 'rate_limit_buckets'
      AND c.relpersistence = 'p'
  ) THEN
    ALTER TABLE hot_ledger.rate_limit_buckets SET UNLOGGED;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS hot_ledger.ledger_entries (
  entry_id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES hot_ledger.users(id),
  account_type_id smallint NOT NULL CHECK (account_type_id BETWEEN 1 AND 4),
  currency text NOT NULL CHECK ((account_type_id < 3 AND currency = 'ZiG') OR (account_type_id >= 3 AND currency = 'USD')),
  entry_type text NOT NULL CHECK (
    entry_type IN (
      'OPENING_FLOAT',
      'DEPOSIT',
      'SANDBOX_DEPOSIT',
      'RECHARGE_DEBIT',
      'ORDER_REFUND',
      'LATE_EXPIRY_CREDIT',
      'MANUAL_ADJUSTMENT'
    )
  ),
  delta_cents bigint NOT NULL CHECK (delta_cents <> 0),
  balance_after_cents bigint NOT NULL CHECK (balance_after_cents >= 0),
  order_id text,
  reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  data jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS ledger_entries_user_acct_created_idx
  ON hot_ledger.ledger_entries (user_id, account_type_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ledger_entries_order_idx
  ON hot_ledger.ledger_entries (order_id)
  WHERE order_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS ledger_entries_ref_idx
  ON hot_ledger.ledger_entries (reference)
  WHERE reference IS NOT NULL;

CREATE OR REPLACE FUNCTION hot_ledger.ledger_entry_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Ledger journal entries are append-only' USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS ledger_entry_immutable ON hot_ledger.ledger_entries;
CREATE TRIGGER ledger_entry_immutable BEFORE UPDATE OR DELETE ON hot_ledger.ledger_entries
  FOR EACH ROW EXECUTE FUNCTION hot_ledger.ledger_entry_immutable();

DROP TRIGGER IF EXISTS ledger_entry_no_truncate ON hot_ledger.ledger_entries;
CREATE TRIGGER ledger_entry_no_truncate BEFORE TRUNCATE ON hot_ledger.ledger_entries
  FOR EACH STATEMENT EXECUTE FUNCTION hot_ledger.ledger_entry_immutable();

-- Backfill OPENING_FLOAT journal entries for any pre-existing non-zero stock_accounts
INSERT INTO hot_ledger.ledger_entries
  (entry_id, user_id, account_type_id, currency, entry_type, delta_cents, balance_after_cents, reference, created_at, data)
SELECT
  'JRN-INIT-' || sa.user_id || '-' || sa.account_type_id,
  sa.user_id,
  sa.account_type_id,
  sa.currency,
  'OPENING_FLOAT',
  sa.balance_cents,
  sa.balance_cents,
  'MIGRATION-007-BACKFILL',
  now(),
  jsonb_build_object(
    'entryId', 'JRN-INIT-' || sa.user_id || '-' || sa.account_type_id,
    'userId', sa.user_id,
    'accountTypeId', sa.account_type_id,
    'currency', sa.currency,
    'entryType', 'OPENING_FLOAT',
    'deltaCents', sa.balance_cents,
    'balanceAfterCents', sa.balance_cents,
    'createdAt', now(),
    'reference', 'MIGRATION-007-BACKFILL'
  )
FROM hot_ledger.stock_accounts sa
WHERE sa.balance_cents > 0
  AND NOT EXISTS (
    SELECT 1 FROM hot_ledger.ledger_entries le
    WHERE le.user_id = sa.user_id AND le.account_type_id = sa.account_type_id
  )
ON CONFLICT (entry_id) DO NOTHING;
