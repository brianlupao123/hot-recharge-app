-- Keep the original event immutable. Each movement books the other side to
-- a named account in the same currency and transaction as the wallet leg.
SET LOCAL search_path = hot_ledger, public;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM hot_ledger.users WHERE data ?| ARRAY['pinHash','salt','pinIterations']
      AND (nullif(pin_hash,'') IS NULL OR nullif(pin_salt,'') IS NULL OR pin_iterations IS NULL OR pin_iterations < 1)) THEN
    RAISE EXCEPTION 'Incomplete dedicated PIN columns. Reconcile before migration.';
  END IF;
END $$;
UPDATE hot_ledger.users SET data = data - ARRAY['pinHash','salt','pinIterations']
WHERE data ?| ARRAY['pinHash','salt','pinIterations'];

CREATE OR REPLACE FUNCTION hot_ledger.counter_account(kind text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT CASE kind WHEN 'OPENING_FLOAT' THEN 'OPENING_EQUITY'
    WHEN 'DEPOSIT' THEN 'COLLECTION_CLEARING' WHEN 'SANDBOX_DEPOSIT' THEN 'SANDBOX_CLEARING'
    WHEN 'RECHARGE_DEBIT' THEN 'RECHARGE_CLEARING' WHEN 'ORDER_REFUND' THEN 'RECHARGE_CLEARING'
    WHEN 'LATE_EXPIRY_CREDIT' THEN 'COLLECTION_CLEARING'
    WHEN 'MANUAL_ADJUSTMENT' THEN 'ADJUSTMENTS' END
$$;

CREATE TABLE IF NOT EXISTS hot_ledger.ledger_offsets (
  entry_id text PRIMARY KEY REFERENCES hot_ledger.ledger_entries(entry_id),
  posting_no bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  account text NOT NULL,
  currency text NOT NULL CHECK (currency IN ('USD','ZiG')),
  delta_cents bigint NOT NULL CHECK (delta_cents <> 0)
);

-- Reconstruct the transaction sequence from recorded ending balances. Timestamps
-- can collide or arrive out of order during recovery, so they do not define posting order.
WITH RECURSIVE acct_groups AS (
  SELECT DISTINCT user_id,account_type_id FROM hot_ledger.ledger_entries
), chain AS (
  SELECT user_id,account_type_id,0::bigint AS balance,0 AS depth,ARRAY[]::text[] AS seen FROM acct_groups
  UNION ALL
  SELECT w.user_id,w.account_type_id,e.balance_after_cents,w.depth+1,w.seen||e.entry_id
  FROM chain w
  JOIN hot_ledger.ledger_entries e ON e.user_id=w.user_id AND e.account_type_id=w.account_type_id
    AND NOT (e.entry_id=ANY(w.seen))
    AND e.balance_after_cents=w.balance+e.delta_cents
), sequenced AS (
  SELECT user_id,account_type_id,depth,seen[array_length(seen,1)] AS entry_id FROM chain WHERE depth>0
)
INSERT INTO hot_ledger.ledger_offsets(entry_id,account,currency,delta_cents)
SELECT e.entry_id,hot_ledger.counter_account(e.entry_type),e.currency,-e.delta_cents
FROM sequenced s JOIN hot_ledger.ledger_entries e USING(entry_id)
ORDER BY s.user_id,s.account_type_id,s.depth
ON CONFLICT (entry_id) DO NOTHING;

DO $$ BEGIN
  IF (SELECT count(*) FROM hot_ledger.ledger_offsets) <>
     (SELECT count(*) FROM hot_ledger.ledger_entries) THEN
    RAISE EXCEPTION 'Existing wallet journal does not form an exact balance chain. Keep the pilot paused and reconcile.';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION hot_ledger.post_offset() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO hot_ledger.ledger_offsets(entry_id,account,currency,delta_cents)
  VALUES (NEW.entry_id,hot_ledger.counter_account(NEW.entry_type),NEW.currency,-NEW.delta_cents);
  IF NOT FOUND THEN RAISE EXCEPTION 'Missing offset posting'; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE TRIGGER post_offset AFTER INSERT ON hot_ledger.ledger_entries
FOR EACH ROW EXECUTE FUNCTION hot_ledger.post_offset();
CREATE OR REPLACE TRIGGER offset_immutable BEFORE UPDATE OR DELETE ON hot_ledger.ledger_offsets
FOR EACH ROW EXECUTE FUNCTION hot_ledger.ledger_entry_immutable();
CREATE OR REPLACE TRIGGER offset_no_truncate BEFORE TRUNCATE ON hot_ledger.ledger_offsets
FOR EACH STATEMENT EXECUTE FUNCTION hot_ledger.ledger_entry_immutable();

CREATE OR REPLACE VIEW hot_ledger.ledger_postings AS
SELECT entry_id, 'WALLET:' || user_id || ':' || account_type_id AS account, currency, delta_cents
FROM hot_ledger.ledger_entries
UNION ALL
SELECT entry_id, account, currency, delta_cents FROM hot_ledger.ledger_offsets;

-- Shared by the reconciler, readiness SQL, capacity checks and locked release.
-- Anchor on the expected user x account set, including zero-balance accounts.
CREATE OR REPLACE FUNCTION hot_ledger.journal_issues()
RETURNS TABLE(user_id text, account_type_id integer, currency text, stock_cents bigint, journal_cents bigint)
LANGUAGE sql STABLE AS $$
WITH movements AS (
  SELECT e.*, c.posting_no, c.account, c.currency AS offset_currency, c.delta_cents AS offset_delta,
    sum(e.delta_cents) OVER (PARTITION BY e.user_id,e.account_type_id ORDER BY c.posting_no
      ROWS UNBOUNDED PRECEDING) AS running
  FROM hot_ledger.ledger_entries e LEFT JOIN hot_ledger.ledger_offsets c USING(entry_id)
), totals AS (
  SELECT m.user_id,m.account_type_id,sum(m.delta_cents)::bigint AS total,
    bool_or(m.posting_no IS NULL OR m.offset_currency IS DISTINCT FROM m.currency
      OR m.offset_delta IS DISTINCT FROM -m.delta_cents OR m.account IS DISTINCT FROM hot_ledger.counter_account(m.entry_type)
      OR m.running <> m.balance_after_cents
      OR m.data->>'entryId' IS DISTINCT FROM m.entry_id OR m.data->>'userId' IS DISTINCT FROM m.user_id
      OR m.data->>'accountTypeId' IS DISTINCT FROM m.account_type_id::text
      OR m.data->>'currency' IS DISTINCT FROM m.currency OR m.data->>'entryType' IS DISTINCT FROM m.entry_type
      OR m.data->>'deltaCents' IS DISTINCT FROM m.delta_cents::text
      OR m.data->>'balanceAfterCents' IS DISTINCT FROM m.balance_after_cents::text
      OR m.data->>'reference' IS DISTINCT FROM m.reference OR m.data->>'orderId' IS DISTINCT FROM m.order_id
      OR (m.entry_type IN ('RECHARGE_DEBIT','ORDER_REFUND','SANDBOX_DEPOSIT') AND
        (p.order_id IS NULL OR p.user_id IS DISTINCT FROM m.user_id OR p.agent_reference IS DISTINCT FROM m.reference
         OR p.account_type_id <> m.account_type_id OR p.currency <> m.currency
         OR m.delta_cents <> CASE WHEN m.entry_type='RECHARGE_DEBIT' THEN -p.amount_cents ELSE p.amount_cents END
         OR m.entry_id <> CASE m.entry_type WHEN 'RECHARGE_DEBIT' THEN 'JRN-DEB-'
                 WHEN 'ORDER_REFUND' THEN 'JRN-REF-' ELSE 'JRN-SBX-' END || m.order_id
         OR (m.entry_type='RECHARGE_DEBIT' AND NOT p.wallet_debited)
         OR (m.entry_type='ORDER_REFUND' AND NOT p.wallet_refunded)
         OR (m.entry_type='SANDBOX_DEPOSIT' AND (p.status <> 'DELIVERED' OR p.purpose <> 'deposit'))))
    ) AS invalid
  FROM movements m LEFT JOIN hot_ledger.payment_orders p ON p.order_id=m.order_id
  GROUP BY m.user_id,m.account_type_id
), missing AS (
  SELECT DISTINCT p.user_id,p.account_type_id
  FROM hot_ledger.payment_orders p
  WHERE (p.wallet_debited AND NOT EXISTS (SELECT FROM hot_ledger.ledger_entries e
           WHERE e.entry_id='JRN-DEB-'||p.order_id AND e.entry_type='RECHARGE_DEBIT' AND e.order_id=p.order_id))
     OR (p.wallet_refunded AND NOT EXISTS (SELECT FROM hot_ledger.ledger_entries e
           WHERE e.entry_id='JRN-REF-'||p.order_id AND e.entry_type='ORDER_REFUND' AND e.order_id=p.order_id))
     OR (p.data ? 'sandboxPayerTag' AND p.status='DELIVERED' AND p.purpose='deposit'
         AND NOT EXISTS (SELECT FROM hot_ledger.ledger_entries e WHERE e.entry_id='JRN-SBX-'||p.order_id
           AND e.entry_type='SANDBOX_DEPOSIT' AND e.order_id=p.order_id))
)
SELECT u.id,k.n,CASE WHEN k.n<3 THEN 'ZiG' ELSE 'USD' END,
       coalesce(s.balance_cents,-1),coalesce(t.total,0)
FROM hot_ledger.users u CROSS JOIN generate_series(1,4) k(n)
LEFT JOIN hot_ledger.stock_accounts s ON s.user_id=u.id AND s.account_type_id=k.n
LEFT JOIN totals t ON t.user_id=u.id AND t.account_type_id=k.n
LEFT JOIN missing x ON x.user_id=u.id AND x.account_type_id=k.n
WHERE s.balance_cents IS DISTINCT FROM coalesce(t.total,0) OR t.invalid OR x.user_id IS NOT NULL
   OR u.data->'stockBalances'->(k.n-1) IS DISTINCT FROM to_jsonb(s.balance_cents / 100.0)
   OR (k.n=1 AND u.data->'walletBalanceZig' IS DISTINCT FROM to_jsonb(s.balance_cents / 100.0))
   OR (k.n=3 AND u.data->'walletBalanceUsd' IS DISTINCT FROM to_jsonb(s.balance_cents / 100.0))
$$;
