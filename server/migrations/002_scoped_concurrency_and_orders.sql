-- Migration 002: Scoped query indexes, atomic fiscal sequence, idempotency expiry index, and multi-instance rate limiting
-- Additive and safely reversible via 002_scoped_concurrency_and_orders.down.sql

SET LOCAL search_path = hot_ledger, public;

CREATE SEQUENCE IF NOT EXISTS hot_ledger.fiscal_invoice_seq START 1043;

ALTER TABLE idempotency ADD COLUMN IF NOT EXISTS expires_at bigint;
CREATE INDEX IF NOT EXISTS idempotency_expires_idx ON idempotency (expires_at);

CREATE INDEX IF NOT EXISTS users_email_lower_idx ON users (lower(email));
CREATE INDEX IF NOT EXISTS users_phone_lower_idx ON users (lower(phone));

CREATE INDEX IF NOT EXISTS transactions_user_status_ts_idx ON transactions (user_id, status, timestamp DESC, id DESC);
CREATE INDEX IF NOT EXISTS transactions_status_ts_idx ON transactions (status, timestamp DESC);
CREATE INDEX IF NOT EXISTS transactions_account_status_idx ON transactions (account_type_id, status, currency);
CREATE INDEX IF NOT EXISTS transactions_user_product_ts_idx ON transactions (user_id, product_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS reservations_status_expires_idx ON reservations (status, expires_at);
CREATE INDEX IF NOT EXISTS audit_logs_ts_idx ON audit_logs (timestamp DESC);

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key text PRIMARY KEY,
  count integer NOT NULL DEFAULT 0,
  window_end bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limit_buckets_window_idx ON rate_limit_buckets (window_end);
