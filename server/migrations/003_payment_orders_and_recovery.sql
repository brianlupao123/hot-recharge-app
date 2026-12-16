-- Migration 003: Durable payment orders, deduplicated provider callbacks, and recovery exceptions
-- Additive and safely reversible via 003_payment_orders_and_recovery.down.sql

SET LOCAL search_path = hot_ledger, public;

CREATE TABLE IF NOT EXISTS hot_ledger.payment_orders (
  order_id text PRIMARY KEY,
  agent_reference text NOT NULL UNIQUE,
  user_id text REFERENCES hot_ledger.users(id),
  purpose text NOT NULL CHECK (purpose IN ('recharge', 'recharge_settlement', 'deposit')),
  payment_method text NOT NULL CHECK (payment_method IN ('Wallet', 'EcoCash', 'OneMoney', 'InnBucks', 'Card')),
  product_id integer,
  target text,
  amount_cents bigint NOT NULL CHECK (amount_cents > 0),
  currency text NOT NULL CHECK (currency IN ('USD', 'ZiG')),
  account_type_id smallint NOT NULL CHECK (account_type_id BETWEEN 1 AND 4),
  status text NOT NULL CHECK (
    status IN (
      'INITIATED',
      'COLLECTION_PENDING',
      'COLLECTION_CONFIRMED',
      'WALLET_DEBITED',
      'FULFILLMENT_PENDING',
      'DELIVERED',
      'FAILED',
      'EXPIRED',
      'REFUNDED',
      'EXCEPTION'
    )
  ),
  provider_reference text,
  recharge_reference text,
  wallet_debited boolean NOT NULL DEFAULT false,
  wallet_refunded boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  data jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS payment_orders_user_created_idx
  ON hot_ledger.payment_orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_orders_status_updated_idx
  ON hot_ledger.payment_orders (status, updated_at DESC);
CREATE INDEX IF NOT EXISTS payment_orders_provider_ref_idx
  ON hot_ledger.payment_orders (provider_reference);
CREATE INDEX IF NOT EXISTS payment_orders_recharge_ref_idx
  ON hot_ledger.payment_orders (recharge_reference);

CREATE TABLE IF NOT EXISTS hot_ledger.provider_events (
  event_key text PRIMARY KEY,
  provider text NOT NULL,
  provider_reference text NOT NULL,
  order_id text,
  received_at timestamptz NOT NULL DEFAULT now(),
  outcome text NOT NULL,
  data jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS provider_events_provider_ref_idx
  ON hot_ledger.provider_events (provider, provider_reference);

CREATE TABLE IF NOT EXISTS hot_ledger.recovery_exceptions (
  id text PRIMARY KEY,
  order_id text,
  agent_reference text,
  user_id text,
  category text NOT NULL CHECK (
    category IN (
      'LATE_PAYMENT_AFTER_EXPIRY',
      'CONFLICTING_PROVIDER_CALLBACK',
      'UPSTREAM_TIMEOUT_PENDING',
      'REFUND_ISSUED'
    )
  ),
  amount_cents bigint NOT NULL CHECK (amount_cents >= 0),
  currency text NOT NULL CHECK (currency IN ('USD', 'ZiG')),
  resolved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  data jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS recovery_exceptions_open_idx
  ON hot_ledger.recovery_exceptions (resolved, created_at DESC);
