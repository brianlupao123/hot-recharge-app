-- Reversible rollback for Migration 003
SET LOCAL search_path = hot_ledger, public;

DROP INDEX IF EXISTS hot_ledger.recovery_exceptions_open_idx;
DROP TABLE IF EXISTS hot_ledger.recovery_exceptions;

DROP INDEX IF EXISTS hot_ledger.provider_events_provider_ref_idx;
DROP TABLE IF EXISTS hot_ledger.provider_events;

DROP INDEX IF EXISTS hot_ledger.payment_orders_recharge_ref_idx;
DROP INDEX IF EXISTS hot_ledger.payment_orders_provider_ref_idx;
DROP INDEX IF EXISTS hot_ledger.payment_orders_status_updated_idx;
DROP INDEX IF EXISTS hot_ledger.payment_orders_user_created_idx;
DROP TABLE IF EXISTS hot_ledger.payment_orders;
