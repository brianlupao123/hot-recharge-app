import { readPilotPolicy } from './pilot';
import { readFileSync } from 'node:fs';

export function readConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const port = Number(env.PORT ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');

  const databaseUrl = env.DATABASE_URL || undefined;
  const storeDriver = env.STORE_DRIVER || (databaseUrl ? 'postgres' : 'json');
  if (storeDriver !== 'json' && storeDriver !== 'postgres') throw new Error('STORE_DRIVER must be json or postgres.');
  if (storeDriver === 'postgres' && !databaseUrl) throw new Error('DATABASE_URL is required for the PostgreSQL store.');
  if (storeDriver === 'postgres' && !/^postgres(?:ql)?:\/\//.test(databaseUrl!)) {
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL.');
  }

  const baseUrl = env.HOT_RECHARGE_BASE_URL || env.HOT_API_BASE_URL || 'https://ssl.hot.co.zw/api/v3/';
  let hotUrl: URL;
  try { hotUrl = new URL(baseUrl); }
  catch { throw new Error('HOT_RECHARGE_BASE_URL must be a valid API URL.'); }
  if (hotUrl.protocol !== 'https:' || hotUrl.username || hotUrl.password || hotUrl.search || hotUrl.hash) {
    throw new Error('HOT_RECHARGE_BASE_URL must use HTTPS and contain only the host and path.');
  }

  const accessCode = env.HOT_RECHARGE_ACCESS_CODE || env.HOT_API_EMAIL;
  const password = env.HOT_RECHARGE_PASSWORD || env.HOT_API_PASSWORD;
  const apiToken = env.HOT_RECHARGE_API_TOKEN;
  if (Boolean(accessCode) !== Boolean(password)) throw new Error('HOT V3 login requires both credentials.');
  if (production && !env.JWT_SECRET) throw new Error('JWT_SECRET is required in production.');
  if (env.DATABASE_SSL && !['true', 'false'].includes(env.DATABASE_SSL)) throw new Error('DATABASE_SSL must be true or false.');
  if (env.DATABASE_SSL_REJECT_UNAUTHORIZED && !['true', 'false'].includes(env.DATABASE_SSL_REJECT_UNAUTHORIZED)) {
    throw new Error('DATABASE_SSL_REJECT_UNAUTHORIZED must be true or false.');
  }

  if (production) {
    if (storeDriver !== 'postgres' || !databaseUrl) throw new Error('Production requires PostgreSQL.');
    const url = new URL(databaseUrl);
    if (env.DATABASE_SSL === 'false' || env.DATABASE_SSL_REJECT_UNAUTHORIZED === 'false' ||
        env.NODE_TLS_REJECT_UNAUTHORIZED === '0' || !url.hostname || url.search || url.hash) {
      throw new Error('Production requires verified database TLS and a dedicated PostgreSQL URL without connection overrides.');
    }
  }

  const trustProxyHops = Number(env.TRUST_PROXY_HOPS ?? (env.RENDER === 'true' ? 1 : 0));
  if (!Number.isSafeInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 4) throw new Error('Invalid TRUST_PROXY_HOPS.');
  const identifiers = (value?: string) => new Set((value ?? '').split(',').map(id => id.trim()).filter(Boolean));

  let databaseSslCa = env.DATABASE_SSL_CA || undefined;
  const caFile = env.DATABASE_SSL_CA_FILE || env.PGSSLROOTCERT;
  if (!databaseSslCa && caFile) {
    try {
      const pem = readFileSync(caFile, 'utf8');
      if (!pem.includes('-----BEGIN CERTIFICATE-----')) {
        throw new Error('CA file does not contain a valid PEM certificate.');
      }
      databaseSslCa = pem;
    } catch (error) {
      throw new Error(`Invalid database TLS CA certificate file: ${(error as Error).message}`);
    }
  }

  const liveOperatorUsers = identifiers(env.HOT_LIVE_OPERATOR_USER_IDS);
  const reconciliationUsers = identifiers(env.RECONCILIATION_USER_IDS);
  const pilot = readPilotPolicy(env, liveOperatorUsers, reconciliationUsers, hotUrl, Boolean(accessCode || apiToken));
  const restricted = production || (env.NODE_ENV !== 'test' && Boolean(accessCode || apiToken));
  // Never echo arbitrary environment strings on public probes.
  const commit = env.RENDER_GIT_COMMIT || env.HOT_RELEASE_SHA || '';
  const revision = /^[a-f0-9]{40}$/i.test(commit) ? commit.toLowerCase() : null;
  return Object.freeze({
    revision, restricted, pilot, liveOperatorUsers, reconciliationUsers,
    port, production, storeDriver, databaseUrl, trustProxyHops,
    ecocashApiUrl: env.ECOCASH_API_URL,
    onemoneyApiUrl: env.ONEMONEY_API_URL,
    ecocashSecret: env.ECOCASH_WEBHOOK_SECRET,
    onemoneySecret: env.ONEMONEY_WEBHOOK_SECRET,
    databaseSsl: env.DATABASE_SSL ? env.DATABASE_SSL === 'true' : production,
    // Enable only on direct or session-affine PostgreSQL connections.
    preparedLedgerQueries: env.PG_PREPARED_LEDGER_QUERIES === 'true',
    databaseSslRejectUnauthorized: env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
    databaseSslCa,
    ledgerPath: env.LEDGER_PATH,
    jwtSecret: env.JWT_SECRET,
    corsOrigin: env.CORS_ORIGIN,
    hot: Object.freeze({ ...(pilot ? { pilot } : {}), baseUrl: hotUrl.href.replace(/\/?$/, '/'), accessCode, password, apiToken })
  });
}

export type Config = ReturnType<typeof readConfig>;

export function getRedactedConfigSummary(config = readConfig()) {
  return {
    production: config.production,
    port: config.port,
    storeDriver: config.storeDriver,
    hotCredentialsConfigured: Boolean(config.hot.apiToken || config.hot.accessCode),
    databaseConfigured: Boolean(config.databaseUrl),
    jwtConfigured: Boolean(config.jwtSecret)
  };
}
