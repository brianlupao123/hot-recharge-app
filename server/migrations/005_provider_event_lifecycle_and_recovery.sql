-- Migration 005: Durable provider-event lifecycle, leasing, FIFO recovery indexes, and expanded recovery exception categories
-- Additive and safely reversible via 005_provider_event_lifecycle_and_recovery.down.sql

SET LOCAL search_path = hot_ledger, public;

ALTER TABLE hot_ledger.provider_events
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'PROCESSED',
  ADD COLUMN IF NOT EXISTS attempt_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS lease_owner text,
  ADD COLUMN IF NOT EXISTS lease_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS processed_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS last_error text,
  ADD COLUMN IF NOT EXISTS user_id text,
  ADD COLUMN IF NOT EXISTS amount_cents bigint,
  ADD COLUMN IF NOT EXISTS currency text,
  ADD COLUMN IF NOT EXISTS purpose text,
  ADD COLUMN IF NOT EXISTS reservation_reference text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'hot_ledger.provider_events'::regclass
      AND conname = 'provider_events_status_check'
  ) THEN
    ALTER TABLE hot_ledger.provider_events
      ADD CONSTRAINT provider_events_status_check
      CHECK (status IN ('RECEIVED', 'PROCESSING', 'PROCESSED', 'RETRY_PENDING', 'FAILED', 'MANUAL_REVIEW'));
  END IF;
END $$;

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'hot_ledger.recovery_exceptions'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%category%'
  LOOP
    EXECUTE format('ALTER TABLE hot_ledger.recovery_exceptions DROP CONSTRAINT %I', r.conname);
  END LOOP;

  ALTER TABLE hot_ledger.recovery_exceptions
    ADD CONSTRAINT recovery_exceptions_category_check
    CHECK (
      category IN (
        'LATE_PAYMENT_AFTER_EXPIRY',
        'CONFLICTING_PROVIDER_CALLBACK',
        'UPSTREAM_TIMEOUT_PENDING',
        'REFUND_ISSUED',
        'PROVIDER_EVENT_RECOVERY_FAILED',
        'PROVIDER_EVENT_MANUAL_REVIEW',
        'PRE_DISPATCH_CRASH_REFUND'
      )
    );
END $$;

CREATE INDEX IF NOT EXISTS provider_events_recoverable_idx
  ON hot_ledger.provider_events (status, updated_at ASC)
  WHERE status IN ('RECEIVED', 'PROCESSING', 'RETRY_PENDING');

CREATE INDEX IF NOT EXISTS provider_events_manual_review_idx
  ON hot_ledger.provider_events (status, updated_at DESC)
  WHERE status = 'MANUAL_REVIEW';

CREATE INDEX IF NOT EXISTS payment_orders_pending_fifo_idx
  ON hot_ledger.payment_orders (created_at ASC, order_id ASC)
  WHERE status IN ('INITIATED', 'COLLECTION_PENDING', 'COLLECTION_CONFIRMED', 'WALLET_DEBITED', 'FULFILLMENT_PENDING');

CREATE INDEX IF NOT EXISTS transactions_pending_fifo_idx
  ON hot_ledger.transactions (timestamp ASC, id ASC)
  WHERE status = 'PENDING';
