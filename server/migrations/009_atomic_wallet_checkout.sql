-- Wallet debits run in one SQL call. Dispatch still needs a separate commit.
-- All tables are schema qualified. This function runs with caller permissions.
CREATE OR REPLACE FUNCTION hot_ledger.book_wallet(o jsonb, claim jsonb, guard_pause boolean)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  uid text := o->>'userId';
  ref text := o->>'agentReference';
  oid_key text := o->>'orderId';
  acct integer := (o->>'accountTypeId')::integer;
  cur text := o->>'currency';
  amount numeric := (o->>'amount')::numeric * 100;
  balances bigint[];
  paused boolean;
  reason text;
  stamp timestamptz := (o->>'createdAt')::timestamptz;
  conflict_table text;
BEGIN
  IF amount IS NULL OR amount <= 0 OR amount <> trunc(amount) OR amount > 9007199254740991
     OR acct IS NULL OR acct NOT BETWEEN 1 AND 4 OR
     cur IS DISTINCT FROM (CASE WHEN acct < 3 THEN 'ZiG' ELSE 'USD' END)
     OR o->>'paymentMethod' IS DISTINCT FROM 'Wallet'
     OR (claim IS NOT NULL AND (claim->>'owner' IS DISTINCT FROM uid
        OR claim->>'key' IS DISTINCT FROM 'recharge:' || ref)) THEN
    RAISE EXCEPTION 'Invalid wallet debit';
  END IF;
  IF guard_pause THEN
    SELECT purchases_paused, pause_reason INTO paused, reason
      FROM hot_ledger.system_controls WHERE singleton_id = 1 FOR SHARE;
    IF paused IS DISTINCT FROM false THEN
      RETURN jsonb_build_object('kind','paused','pauseReason',reason);
    END IF;
  END IF;
  -- Serialize every account of one wallet in deterministic order, including
  -- utility accounts. A missing row must not be regenerated from a mirror.
  SELECT array_agg(balance_cents ORDER BY account_type_id) INTO balances
    FROM (SELECT account_type_id,balance_cents FROM hot_ledger.stock_accounts
          WHERE user_id=uid ORDER BY account_type_id FOR UPDATE) AS locked;
  IF balances IS NULL THEN RETURN jsonb_build_object('kind','not_found'); END IF;
  IF cardinality(balances) <> 4 THEN RAISE EXCEPTION 'Incomplete stock accounts'; END IF;
  IF EXISTS (SELECT FROM hot_ledger.transactions WHERE agent_reference=ref)
      OR EXISTS (SELECT FROM hot_ledger.payment_orders WHERE order_id=oid_key OR agent_reference=ref)
      OR (claim IS NOT NULL AND EXISTS (SELECT FROM hot_ledger.idempotency WHERE key=claim->>'key')) THEN
    RETURN jsonb_build_object('kind','duplicate_reference');
  END IF;
  IF balances[acct] < amount THEN RETURN jsonb_build_object('kind','insufficient_funds'); END IF;
  balances[acct] := balances[acct]-amount::bigint;

  INSERT INTO hot_ledger.payment_orders
    (order_id,agent_reference,user_id,purpose,payment_method,product_id,target,amount_cents,currency,
     account_type_id,status,provider_reference,recharge_reference,wallet_debited,wallet_refunded,
     created_at,updated_at,expires_at,data)
  VALUES (oid_key,ref,uid,o->>'purpose','Wallet',(o->>'productId')::integer,o->>'target',
     amount::bigint,cur,acct,'WALLET_DEBITED',o->>'providerReference',o->>'rechargeReference',
     true,false,stamp,(o->>'updatedAt')::timestamptz,(o->>'expiresAt')::timestamptz,o);
  IF NOT FOUND THEN RAISE EXCEPTION 'Missing wallet order'; END IF;
  IF claim IS NOT NULL THEN
    INSERT INTO hot_ledger.idempotency(key,expires_at,data)
    VALUES(claim->>'key',(claim->>'expiresAt')::bigint,claim-'key');
    IF NOT FOUND THEN RAISE EXCEPTION 'Missing wallet claim'; END IF;
  END IF;
  UPDATE hot_ledger.stock_accounts SET balance_cents=balances[acct]
  WHERE user_id=uid AND account_type_id=acct;
  IF NOT FOUND THEN RAISE EXCEPTION 'Missing wallet account'; END IF;
  UPDATE hot_ledger.users SET data=data||jsonb_build_object('stockBalances',
    jsonb_build_array(balances[1]/100.0,balances[2]/100.0,balances[3]/100.0,balances[4]/100.0),
    'walletBalanceZig',balances[1]/100.0,'walletBalanceUsd',balances[3]/100.0)
  WHERE id=uid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Missing wallet mirror'; END IF;

  INSERT INTO hot_ledger.ledger_entries
    (entry_id,user_id,account_type_id,currency,entry_type,delta_cents,balance_after_cents,order_id,reference,created_at,data)
  VALUES ('JRN-DEB-'||oid_key,uid,acct,cur,'RECHARGE_DEBIT',-amount::bigint,balances[acct],oid_key,ref,stamp,
    jsonb_build_object('entryId','JRN-DEB-'||oid_key,'userId',uid,'accountTypeId',acct,'currency',cur,
      'entryType','RECHARGE_DEBIT','deltaCents',-amount::bigint,'balanceAfterCents',balances[acct],
      'orderId',oid_key,'reference',ref,'createdAt',o->>'createdAt'));
  IF NOT FOUND THEN RAISE EXCEPTION 'Missing wallet journal'; END IF;
  RETURN jsonb_build_object('kind','created','balance',balances[acct]/100.0);
EXCEPTION WHEN unique_violation THEN
  -- PL/pgSQL rolls back the entire block. Never mask a missing or conflicting posting.
  GET STACKED DIAGNOSTICS conflict_table = TABLE_NAME;
  IF conflict_table NOT IN ('payment_orders','idempotency') THEN RAISE; END IF;
  RETURN jsonb_build_object('kind','duplicate_reference');
END $$;
