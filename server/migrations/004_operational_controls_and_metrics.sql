CREATE SCHEMA IF NOT EXISTS hot_ledger;
SET LOCAL search_path = hot_ledger, public;

CREATE TABLE IF NOT EXISTS system_controls (
  singleton_id smallint PRIMARY KEY DEFAULT 1 CHECK (singleton_id = 1),
  purchases_paused boolean NOT NULL DEFAULT false,
  pause_reason text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);

INSERT INTO system_controls (singleton_id, purchases_paused, pause_reason, updated_by)
VALUES (1, false, null, 'system')
ON CONFLICT (singleton_id) DO NOTHING;
