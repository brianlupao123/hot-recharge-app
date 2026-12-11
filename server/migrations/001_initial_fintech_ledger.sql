CREATE SCHEMA IF NOT EXISTS hot_ledger;
SET LOCAL search_path = hot_ledger, public;

CREATE TABLE IF NOT EXISTS ledger_control (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  meta jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  name text NOT NULL,
  phone text UNIQUE NOT NULL,
  email text UNIQUE NOT NULL,
  pin_hash text NOT NULL,
  pin_salt text NOT NULL,
  pin_iterations integer NOT NULL DEFAULT 10000,
  account_type text NOT NULL DEFAULT 'Individuals',
  national_id text,
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  can_reconcile boolean NOT NULL DEFAULT false,
  data jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS stock_accounts (
  user_id text NOT NULL REFERENCES users(id),
  account_type_id smallint NOT NULL CHECK (account_type_id BETWEEN 1 AND 4),
  currency text NOT NULL CHECK ((account_type_id < 3 AND currency = 'ZiG') OR (account_type_id >= 3 AND currency = 'USD')),
  balance_cents bigint NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
  PRIMARY KEY (user_id, account_type_id)
);

CREATE TABLE IF NOT EXISTS transactions (
  id text PRIMARY KEY,
  user_id text REFERENCES users(id),
  reference text NOT NULL,
  agent_reference text NOT NULL UNIQUE,
  product_id integer NOT NULL,
  timestamp timestamptz NOT NULL,
  amount_cents bigint NOT NULL CHECK (amount_cents >= 0),
  currency text NOT NULL CHECK (currency IN ('USD', 'ZiG')),
  account_type_id smallint NOT NULL CHECK ((account_type_id IN (1, 2) AND currency = 'ZiG') OR (account_type_id IN (3, 4) AND currency = 'USD')),
  status text NOT NULL CHECK (status IN ('SUCCESS','FAILED','PENDING','RESERVED')),
  vat_rate numeric(4,2) NOT NULL CHECK ((account_type_id IN (2, 4) AND vat_rate = 0) OR (account_type_id IN (1, 3) AND vat_rate = .15)),
  vat_cents bigint NOT NULL,
  pin text,
  pin_serial text,
  data jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS transactions_user_timestamp ON transactions (user_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS transactions_reference ON transactions (reference);

CREATE TABLE IF NOT EXISTS reservations (
  reference text PRIMARY KEY,
  reserved_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('RESERVED','COMPLETED','EXPIRED','CANCELLED')),
  data jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  attempt_key text PRIMARY KEY,
  failed_attempts integer NOT NULL,
  expires_at bigint NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id text PRIMARY KEY,
  timestamp timestamptz NOT NULL,
  endpoint text NOT NULL,
  method text NOT NULL,
  status_code integer NOT NULL,
  correlation_id text,
  data jsonb NOT NULL
);

CREATE OR REPLACE FUNCTION audit_log_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are append-only' USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_log_immutable ON audit_logs;
CREATE TRIGGER audit_log_immutable BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();
DROP TRIGGER IF EXISTS audit_log_no_truncate ON audit_logs;
CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_immutable();

CREATE TABLE IF NOT EXISTS idempotency (
  key text PRIMARY KEY,
  data jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS fiscal_invoices (
  receipt_number text PRIMARY KEY,
  data jsonb NOT NULL
);
