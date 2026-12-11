import type { AnalyticsSummary, StoredToken } from '../entities/recharge';

export function spendingAnalytics(items: StoredToken[]): AnalyticsSummary {
  const usd = (type: StoredToken['type']) => sum('USD', type);
  const settled = items.filter(item => (!item.status || item.status === 'SUCCESS') && item.syncStatus !== 'QUEUED_OFFLINE');
  const sum = (currency: StoredToken['currency'], type?: StoredToken['type']) => settled
    .filter(item => item.currency === currency && (!type || item.type === type))
    .reduce((cents, item) => cents + Math.round(item.amount * 100), 0) / 100;
  const meters = new Map<string, number>();
  for (const item of settled) if (item.type === 'ZESA') meters.set(item.target, (meters.get(item.target) ?? 0) + 1);
  const topMeter = [...meters].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'No settled meter purchases';
  const month = new Date().toISOString().slice(0, 7);
  const savings = settled.filter(item => item.type === 'ZESA' && item.currency === 'USD' && item.timestamp.startsWith(month))
    .reduce((cents, item) => cents + Math.max(0, Math.round((item.kwh ?? 0) * 12) - Math.round(item.amount * 100)), 0);
  return { totalSpentUsd: sum('USD'), totalSpentZig: sum('ZiG'), zesaTotalUsd: usd('ZESA'), airtimeTotalUsd: usd('AIRTIME'),
    bundlesTotalUsd: usd('BUNDLE') + usd('PIN'), teloneTotal: { USD: usd('TELONE'), ZiG: sum('ZiG', 'TELONE') },
    nyaradzoTotal: { USD: usd('NYARADZO'), ZiG: sum('ZiG', 'NYARADZO') },
    monthlySavingsLifeline: savings / 100, topMeter };
}
