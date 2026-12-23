-- Rollback Migration 005: Remove provider-event lifecycle columns and FIFO indexes
SET LOCAL search_path = hot_ledger, public;

DROP INDEX IF EXISTS hot_ledger.transactions_pending_fifo_idx;
DROP INDEX IF EXISTS hot_ledger.payment_orders_pending_fifo_idx;
DROP INDEX IF EXISTS hot_ledger.provider_events_manual_review_idx;
DROP INDEX IF EXISTS hot_ledger.provider_events_recoverable_idx;

UPDATE hot_ledger.recovery_exceptions
SET category = CASE
  WHEN category = 'PRE_DISPATCH_CRASH_REFUND' THEN 'REFUND_ISSUED'
  WHEN category IN ('PROVIDER_EVENT_RECOVERY_FAILED', 'PROVIDER_EVENT_MANUAL_REVIEW') THEN 'CONFLICTING_PROVIDER_CALLBACK'
  ELSE category
END,
data = jsonb_set(
  data,
  '{category}',
  to_jsonb(
    CASE
      WHEN category = 'PRE_DISPATCH_CRASH_REFUND' THEN 'REFUND_ISSUED'
      WHEN category IN ('PROVIDER_EVENT_RECOVERY_FAILED', 'PROVIDER_EVENT_MANUAL_REVIEW') THEN 'CONFLICTING_PROVIDER_CALLBACK'
      ELSE category
    END::text
  )
)
WHERE category IN ('PRE_DISPATCH_CRASH_REFUND', 'PROVIDER_EVENT_RECOVERY_FAILED', 'PROVIDER_EVENT_MANUAL_REVIEW');

ALTER TABLE hot_ledger.recovery_exceptions
  DROP CONSTRAINT IF EXISTS recovery_exceptions_category_check;

ALTER TABLE hot_ledger.recovery_exceptions
  ADD CONSTRAINT recovery_exceptions_category_check
  CHECK (
    category IN (
      'LATE_PAYMENT_AFTER_EXPIRY',
      'CONFLICTING_PROVIDER_CALLBACK',
      'UPSTREAM_TIMEOUT_PENDING',
      'REFUND_ISSUED'
    )
  );

ALTER TABLE hot_ledger.provider_events
  DROP CONSTRAINT IF EXISTS provider_events_status_check;

ALTER TABLE hot_ledger.provider_events
  DROP COLUMN IF EXISTS reservation_reference,
  DROP COLUMN IF EXISTS purpose,
  DROP COLUMN IF EXISTS currency,
  DROP COLUMN IF EXISTS amount_cents,
  DROP COLUMN IF EXISTS user_id,
  DROP COLUMN IF EXISTS last_error,
  DROP COLUMN IF EXISTS updated_at,
  DROP COLUMN IF EXISTS processed_at,
  DROP COLUMN IF EXISTS lease_expires_at,
  DROP COLUMN IF EXISTS lease_owner,
  DROP COLUMN IF EXISTS attempt_count,
  DROP COLUMN IF EXISTS status;
