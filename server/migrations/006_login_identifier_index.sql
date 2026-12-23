-- findUserByIdentifier ORs three case-insensitive lookups. Migration 002
-- covers email and phone. The ordinary id primary key cannot index lower(id).
CREATE INDEX IF NOT EXISTS users_id_lower_idx ON hot_ledger.users (lower(id));
-- Collect expression statistics immediately on an already populated ledger.
ANALYZE hot_ledger.users;
