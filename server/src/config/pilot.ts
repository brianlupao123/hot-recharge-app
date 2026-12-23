import { createHash } from 'node:crypto';

export interface PilotPolicy {
  readonly releaseId: string;
  readonly operatorIds: readonly string[];
  readonly approvalRef: string;
  readonly fundingRef: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly currency: 'USD' | 'ZiG';
  readonly perOrderCents: number;
  readonly perOperatorCents: number;
  readonly totalCents: number;
  readonly productIds: readonly number[];
  readonly targets: readonly string[];
}

const reference = /^[a-zA-Z0-9][a-zA-Z0-9._-]{2,79}$/;
const validId = (value: string) => reference.test(value) && !/^(USR-AU-001|PREVIEW|LOCAL-)/i.test(value);
const instant = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{3})?Z$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value.replace(/(:\d\d)Z$/, '$1.000Z');

export function readPilotPolicy(env: NodeJS.ProcessEnv, operators: Set<string>, reconcilers: Set<string>,
  hotUrl: URL, credentialsPresent: boolean): PilotPolicy | undefined {
  if (env.HOT_PILOT_ENABLED === undefined || env.HOT_PILOT_ENABLED === 'false') return;
  if (env.HOT_PILOT_ENABLED !== 'true') throw new Error('Invalid HOT_PILOT_ENABLED.');
  if (env.NODE_ENV !== 'production' || !env.DATABASE_URL || env.STORE_DRIVER === 'json' ||
      !credentialsPresent || hotUrl.href.replace(/\/$/, '') !== 'https://ssl.hot.co.zw/api/v3' ||
      !env.JWT_SECRET || Buffer.byteLength(env.JWT_SECRET) < 32 ||
      !env.CORS_ORIGIN || !env.CORS_ORIGIN.split(',').every(item => {
        try {
          const origin = new URL(item.trim());
          return origin.protocol === 'https:' && origin.origin === item.trim();
        } catch { return false; }
      })) throw new Error('Pilot requires production PostgreSQL, HOT V3 credentials, explicit HTTPS origins and a dedicated session secret.');
  if (!operators.size || !reconcilers.size || ![...operators, ...reconcilers].every(validId) ||
      [...operators].some(id => reconcilers.has(id))) {
    throw new Error('Pilot requires separate operator and reconciliation accounts. Demo accounts are excluded.');
  }
  let p: PilotPolicy;
  try { p = JSON.parse(env.HOT_PILOT_POLICY ?? ''); }
  catch { throw new Error('HOT_PILOT_POLICY must contain valid approval and funding limits.'); }
  if (!p || typeof p.approvalRef !== 'string' || typeof p.fundingRef !== 'string' ||
      !reference.test(p.approvalRef) || !reference.test(p.fundingRef) || p.approvalRef === p.fundingRef ||
      !instant(p.startsAt) || !instant(p.endsAt) || Date.parse(p.startsAt) >= Date.parse(p.endsAt) ||
      !['USD', 'ZiG'].includes(p.currency) ||
      ![p.perOrderCents, p.perOperatorCents, p.totalCents].every(n => Number.isSafeInteger(n) && n > 0) ||
      p.perOrderCents > p.perOperatorCents || p.perOperatorCents > p.totalCents ||
      !Array.isArray(p.productIds) || !p.productIds.length || !p.productIds.every(n => Number.isSafeInteger(n) && n > 0) ||
      !Array.isArray(p.targets) || !p.targets.length ||
      !p.targets.every(t => typeof t === 'string' && /^\d{7,20}$/.test(t))) {
    throw new Error('Invalid pilot approval, UTC window, currency, ceilings or allowlists.');
  }
  Object.freeze(p.productIds);
  Object.freeze(p.targets);
  const operatorIds = Object.freeze([...operators].sort());
  const releaseId = createHash('sha256').update(JSON.stringify([p, operatorIds, [...reconcilers].sort()])).digest('hex');
  return Object.freeze({ ...p, operatorIds, releaseId });
}

export function inPilotWindow(policy: PilotPolicy, now = Date.now()) {
  return now >= Date.parse(policy.startsAt) && now < Date.parse(policy.endsAt);
}
