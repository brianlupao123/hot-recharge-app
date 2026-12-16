-- Reversible rollback for 002_scoped_concurrency_and_orders.sql

SET LOCAL search_path = hot_ledger, public;

DROP INDEX IF EXISTS hot_ledger.rate_limit_buckets_window_idx;
DROP TABLE IF EXISTS hot_ledger.rate_limit_buckets;
DROP INDEX IF EXISTS hot_ledger.audit_logs_ts_idx;
DROP INDEX IF EXISTS hot_ledger.reservations_status_expires_idx;
DROP INDEX IF EXISTS hot_ledger.transactions_user_product_ts_idx;
DROP INDEX IF EXISTS hot_ledger.transactions_account_status_idx;
DROP INDEX IF EXISTS hot_ledger.transactions_status_ts_idx;
DROP INDEX IF EXISTS hot_ledger.transactions_user_status_ts_idx;
DROP INDEX IF EXISTS hot_ledger.users_phone_lower_idx;
DROP INDEX IF EXISTS hot_ledger.users_email_lower_idx;
DROP INDEX IF EXISTS hot_ledger.idempotency_expires_idx;
ALTER TABLE hot_ledger.idempotency DROP COLUMN IF EXISTS expires_at;
DROP SEQUENCE IF EXISTS hot_ledger.fiscal_invoice_seq;
