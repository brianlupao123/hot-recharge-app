-- Run on a restored copy first, using a read-only account and verified TLS.
-- Requires migration 005. These reports never credit, settle or release anything.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '15s';

SELECT ssl AS encrypted, version AS tls_version
FROM pg_stat_ssl WHERE pid = pg_backend_pid();

SELECT purchases_paused, updated_at,
       (SELECT meta ? 'pilotRelease' FROM hot_ledger.ledger_control WHERE singleton) AS release_recorded
FROM hot_ledger.system_controls WHERE singleton_id = 1;

-- These groups can overlap. A missing processed_at after migration 005 is
-- ambiguous even if the status column shows PROCESSED.
SELECT count(*) FILTER (WHERE status = 'PROCESSED' AND processed_at IS NULL
                         AND data->'review'->>'evidenceRef' IS NULL) AS historical_without_evidence,
       count(*) FILTER (WHERE status = 'MANUAL_REVIEW'
                         AND data->'review'->>'evidenceRef' IS NULL) AS manual_without_evidence,
       count(*) FILTER (WHERE status IN ('RECEIVED', 'RETRY_PENDING', 'PROCESSING')) AS callbacks_pending,
       (SELECT count(*) FROM hot_ledger.recovery_exceptions WHERE NOT resolved) AS open_exceptions,
       (SELECT count(*) FROM hot_ledger.reservations WHERE status = 'RESERVED') AS reservations,
       (SELECT count(*) FROM hot_ledger.transactions WHERE status = 'PENDING') AS pending_transactions,
       (SELECT count(*) FROM hot_ledger.payment_orders WHERE status IN
         ('INITIATED','COLLECTION_PENDING','COLLECTION_CONFIRMED','WALLET_DEBITED','FULFILLMENT_PENDING','EXCEPTION')) AS open_orders,
       (SELECT count(*) FROM (
         SELECT COALESCE(sa.user_id, j.user_id)
         FROM hot_ledger.stock_accounts sa
         FULL OUTER JOIN (
           SELECT user_id, account_type_id, currency, sum(delta_cents)::bigint AS sum_cents
           FROM hot_ledger.ledger_entries
           GROUP BY 1, 2, 3
         ) j ON sa.user_id = j.user_id AND sa.account_type_id = j.account_type_id AND sa.currency = j.currency
         WHERE COALESCE(sa.balance_cents, -1) <> COALESCE(j.sum_cents, 0)
       ) mismatches) AS journal_discrepancies
FROM hot_ledger.provider_events;

-- Gross debits include later refunds. The service also counts older orders
-- within the configured time window, even without approval metadata.
SELECT data->>'pilotApproval' AS approval_ref, currency, status,
       count(*) AS orders, sum(amount_cents) AS gross_cents
FROM hot_ledger.payment_orders
WHERE wallet_debited AND data ? 'pilotApproval'
GROUP BY 1,2,3 ORDER BY 1,2,3;

-- Keep currencies and general-purpose and utility accounts separate, and compare stock balances against journal sums.
SELECT sa.currency, sa.account_type_id, count(*) AS accounts, sum(sa.balance_cents) AS balance_cents,
       COALESCE((SELECT sum(le.delta_cents) FROM hot_ledger.ledger_entries le
                 WHERE le.currency = sa.currency AND le.account_type_id = sa.account_type_id), 0) AS journal_cents
FROM hot_ledger.stock_accounts sa GROUP BY 1,2 ORDER BY 1,2;
COMMIT;
