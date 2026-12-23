/**
 * Read-only report export. Pure: no React, no storage, no network.
 *
 * Exporting never changes balances or settlements. It only formats data the app already holds.
 * Secrets are never exported: no electricity token digits, no voucher PINs or PIN serials.
 */
import type { AnalyticsSummary, StoredToken } from '../entities/recharge';

/** Zimbabwe (Africa/Harare) is UTC+2 all year, with no daylight saving. */
const HARARE_OFFSET_MS = 2 * 60 * 60 * 1000;

function hararePart(date: Date): string {
  return new Date(date.getTime() + HARARE_OFFSET_MS).toISOString();
}

/** Business date in Harare, as YYYY-MM-DD. */
export function harareBusinessDate(now: Date = new Date()): string {
  return hararePart(now).slice(0, 10);
}

export function reportFileName(now: Date = new Date()): string {
  return `hot-recharge-report-${harareBusinessDate(now)}.csv`;
}

function harareDateTime(timestamp: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return '';
  return hararePart(parsed).slice(0, 16).replace('T', ' ');
}

/** Keep only the last four characters of a phone number, meter or account, so a shared file leaks less. */
export function maskTarget(target: string | undefined): string {
  const value = (target ?? '').trim();
  if (value.length <= 4) return value;
  return `${'*'.repeat(value.length - 4)}${value.slice(-4)}`;
}

/** Quote a CSV cell and stop spreadsheet apps from running text that starts like a formula. */
export function csvCell(value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const row = (cells: Array<string | number | undefined | null>) => cells.map(csvCell).join(',');
const money = (value: number | undefined) => (typeof value === 'number' && Number.isFinite(value) ? value.toFixed(2) : '');

export function buildReportCsv(analytics: AnalyticsSummary | null, items: StoredToken[]): string {
  const lines: string[] = [];

  lines.push(row(['Summary', 'Amount', 'Currency']));
  if (analytics) {
    lines.push(row(['Settled spending', money(analytics.totalSpentUsd), 'USD']));
    lines.push(row(['Settled spending', money(analytics.totalSpentZig), 'ZiG']));
    lines.push(row(['Electricity', money(analytics.zesaTotalUsd), 'USD']));
    lines.push(row(['Airtime', money(analytics.airtimeTotalUsd), 'USD']));
    lines.push(row(['Bundles', money(analytics.bundlesTotalUsd), 'USD']));
    lines.push(row(['TelOne', money(analytics.teloneTotal?.USD), 'USD']));
    lines.push(row(['TelOne', money(analytics.teloneTotal?.ZiG), 'ZiG']));
    lines.push(row(['Nyaradzo', money(analytics.nyaradzoTotal?.USD), 'USD']));
    lines.push(row(['Nyaradzo', money(analytics.nyaradzoTotal?.ZiG), 'ZiG']));
    lines.push(row(['Lifeline savings estimate', money(analytics.monthlySavingsLifeline), 'USD']));
    lines.push(row(['Source', analytics.isPartialOffline ? 'Partial: saved on this phone only' : 'Server and Vault records', '']));
  } else {
    lines.push(row(['No summary available', '', '']));
  }

  lines.push('');
  lines.push(row(['Date (Harare)', 'Type', 'Recipient', 'Amount', 'Currency', 'VAT', 'Receipt', 'Reference', 'Status']));
  for (const item of items) {
    lines.push(row([
      harareDateTime(item.timestamp),
      item.type,
      maskTarget(item.target),
      money(item.amount),
      item.currency,
      money(item.vatAmount),
      item.receiptNumber,
      item.agentReference || item.id,
      item.orderStatus || item.status || ''
    ]));
  }
  return lines.join('\r\n') + '\r\n';
}
