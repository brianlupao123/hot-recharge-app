/**
 * Plain-words copy for the whole app (English, en-ZW). One place to edit wording.
 *
 * Pure module: no React, no React Native. Safe to import from view models, components and tests.
 * Rules: say what happened, then what to do next; no gateway or protocol names in labels;
 * technical detail lives in the `help` entries that open from a "?" button.
 */
import type { PurchaseOutcomeKind } from '../domain/services/purchaseOutcome';
import type { StatusGroup } from '../domain/services/statusRollup';
import { STATUS_GROUP_ORDER } from '../domain/services/statusRollup';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info';

export const LOCALE = 'en-ZW';
export const TIME_ZONE = 'Africa/Harare';

/** "What happens next" for every payment outcome, shown under the result message. */
export const NEXT_STEP: Record<PurchaseOutcomeKind, string> = {
  DRAFT: 'Nothing has been charged. Finish the form and confirm to continue.',
  PAUSED: 'No payment was taken. Try the same order again in a few minutes.',
  QUEUED_OR_UNCERTAIN: 'We are checking with the provider. Do not pay again. Open Vault and look for your reference to see the result.',
  AWAITING_PROVIDER: 'Approve the payment request on your phone. Do not pay again. Vault updates when the provider confirms.',
  RESERVED: 'Your order is on hold. Approve the payment on your phone to finish it.',
  DELIVERED: 'Your token or receipt is saved in Vault. You can copy or share it from there.',
  FULFILLMENT_PENDING: 'Your payment went through and we are waiting for the token. Do not pay again. It will appear in Vault.',
  DECLINED: 'Check the details and try again, or choose another payment method. If money left your account, contact support with your reference.',
  REFUND_PENDING: 'Your refund is being processed. Do not pay again. Check Vault for the final status.',
  REFUNDED: 'The money is back in your wallet. You can place the order again.'
};

export const OUTCOME_TONE: Record<PurchaseOutcomeKind, StatusTone> = {
  DRAFT: 'info',
  PAUSED: 'warning',
  QUEUED_OR_UNCERTAIN: 'warning',
  AWAITING_PROVIDER: 'warning',
  RESERVED: 'warning',
  DELIVERED: 'success',
  FULFILLMENT_PENDING: 'warning',
  DECLINED: 'danger',
  REFUND_PENDING: 'warning',
  REFUNDED: 'info'
};

export function nextStepFor(kind: PurchaseOutcomeKind): string {
  return NEXT_STEP[kind];
}

export function toneFor(kind: PurchaseOutcomeKind): StatusTone {
  return OUTCOME_TONE[kind];
}

/** Offline outbox wording for the connectivity banner. */
export function pendingOrdersText(count: number): string {
  if (count <= 0) return '';
  return count === 1
    ? '1 order is waiting to be sent. It will go through when you are back online.'
    : `${count} orders are waiting to be sent. They will go through when you are back online.`;
}

/** Screen titles and one-line subtitles, free of developer wording. */
export const SCREEN_COPY = {
  home: { title: 'Home', subtitle: 'Your wallet and the services you use most.' },
  zesa: { title: 'ZESA electricity', subtitle: 'Check a meter, then buy a prepaid token.' },
  airtime: { title: 'Airtime and data', subtitle: 'Top up Econet, NetOne or Telecel, or pick a data bundle.' },
  vault: { title: 'Vault', subtitle: 'Your saved tokens, PINs and receipts. Works without data.' },
  wallet: { title: 'Wallet', subtitle: 'Balances for USD and ZiG, and top-ups.' },
  more: { title: 'More', subtitle: 'Everything else in HOT Recharge.' },
  settings: { title: 'Settings', subtitle: 'Appearance, your account and sign out.' },
  fleet: { title: 'Multi-meter fleet', subtitle: 'Buy electricity for several meters in one go.' },
  analytics: { title: 'Reports and receipts', subtitle: 'Tax receipts and a summary of what you spent.' },
  agent: { title: 'Reseller POS', subtitle: 'Sell to customers and track your float and commission.' },
  utilities: { title: 'TelOne and Nyaradzo', subtitle: 'Pay a TelOne account or a Nyaradzo policy.' },
  catalog: { title: 'All products', subtitle: 'Browse every product you can buy, with live options.' },
  manual: { title: 'User manual', subtitle: 'Step-by-step guides and plain-words meanings. Works without data.' }
} as const;

/** Label and plain-words meaning for each status group shown in the status summary. */
export const STATUS_GROUP_COPY: Record<StatusGroup, { label: string; short: string; meaning: string; tone: StatusTone }> = {
  DELIVERED: { label: 'Delivered', short: 'Delivered', meaning: 'Your token, PIN or receipt is saved and ready to use.', tone: 'success' },
  WAITING_OFFLINE: { label: 'Waiting offline', short: 'Waiting offline', meaning: 'Saved on this phone. It will be sent when you are back online.', tone: 'warning' },
  CHECKING: { label: 'Checking with network \u2014 do not pay again', short: 'Checking: do not pay again', meaning: 'We are confirming with the provider. The payment may already have gone through.', tone: 'warning' },
  NOT_COMPLETED: { label: 'Not completed', short: 'Not completed', meaning: 'The order did not go through. Check the details and try again.', tone: 'danger' },
  REFUNDS: { label: 'Refunds', short: 'Refund', meaning: 'Money is being returned, or is already back in your wallet.', tone: 'info' }
};

/** Rows for the status summary. Groups with nothing in them are left out. */
export function buildStatusItems(counts: Record<StatusGroup, number>): Array<{ label: string; meaning: string; count: number; tone: StatusTone }> {
  return STATUS_GROUP_ORDER
    .filter(group => counts[group] > 0)
    .map(group => ({ ...STATUS_GROUP_COPY[group], count: counts[group] }));
}

/** Shown at the top of the Copilot. It only answers questions and opens screens; the drawer has no way to buy or change anything. */
export const COPILOT_SCOPE = 'Copilot answers questions about buying with HOT Recharge and can open a screen for you. It does not place orders or change anything.';

/** Shown on the reports screen so nobody worries that exporting changes money. */
export const REPORT_READ_ONLY_NOTE = 'Read-only summaries and exports. Viewing or exporting reports never alters balances or settlements.';

/** Shown once after a session expires so the person knows why they returned to sign in. */
export const SESSION_ENDED_NOTICE = {
  title: 'Your session has ended',
  body: 'Please sign in again to continue. Your saved tokens and receipts are still safe on this device.',
  action: 'Sign in again'
} as const;

/** The menu behind the "More" tab and the web sidebar. */
export const MORE_ITEMS = [
  { key: 'Wallet', route: 'Wallet', icon: 'wallet', title: 'Wallet', description: 'Balances and top-ups' },
  { key: 'Utilities', route: 'Utilities', icon: 'wifi', title: 'TelOne and Nyaradzo', description: 'Pay a TelOne account or a policy' },
  { key: 'Fleet', route: 'Fleet', icon: 'building', title: 'Multi-meter fleet', description: 'Buy for several meters at once' },
  { key: 'Analytics', route: 'Analytics', icon: 'chart', title: 'Financial reports', description: 'Receipts and spending summary' },
  { key: 'Agent', route: 'Agent', icon: 'store', title: 'Reseller POS', description: 'Float and commission' },
  { key: 'Catalog', route: 'Catalog', icon: 'grid', title: 'All products', description: 'Browse every available product' },
  { key: 'Manual', route: 'Manual', icon: 'file', title: 'User manual', description: 'Guides and plain-words meanings' },
  { key: 'Settings', route: 'Settings', icon: 'settings', title: 'Settings', description: 'Appearance, account, sign out' }
] as const;

/** Technical explanations moved out of labels. Opened from a "?" button. */
export const HELP = {
  stockAccounts: {
    title: 'What are the four wallets?',
    body: 'HOT Recharge keeps four separate balances: USD, USD Utility, ZiG and ZiG Utility. The Utility balances are used for electricity and other utility bills, which are taxed differently from airtime. Each purchase takes money from the matching balance.'
  },
  catalog: {
    title: 'About this list',
    body: 'Every product comes live from the HOT V3 service. The options and prices you see for a product are exactly what the provider returns, so they can change. Technical detail: required options, metadata and stock levels are read from the product list, and customer checks use the customer query.'
  },
  verify: {
    title: 'Why check first?',
    body: 'Checking confirms the name on the meter or account before you pay, so money does not go to the wrong person.'
  },
  reference: {
    title: 'What is a reference?',
    body: 'A reference is the code for one order. If anything looks stuck, quote it to support or look it up in Vault. Never pay again for the same order.'
  },
  gateway: {
    title: 'Connection status',
    body: 'This shows whether HOT Recharge can reach the payment service. Technical detail: requests pass through the V3 gateway, which can slow down or pause when it is busy.'
  }
} as const;

/** Account-type wording. The server decides what each type may do. */
export const ACCOUNT_TYPES = [
  { value: 'Individuals', hint: 'Personal use' },
  { value: 'Retail', hint: 'Shops and small sellers' },
  { value: 'Corporates', hint: 'Companies and organisations' },
  { value: 'API Users', hint: 'Systems that connect to HOT Recharge' }
] as const;

export const NEUTRAL = '\u2014';

/** Money and date formatting for Zimbabwe, with tabular figures applied by the caller. */
export function formatUsd(value: number): string {
  return `$${value.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatZig(value: number): string {
  return `${value.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ZiG`;
}
