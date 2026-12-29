/**
 * A figure of zero is never tinted. Green or red on "0.00" suggests something to act on when there is nothing.
 * Same rule as the Orac-IOS stat card. Pure: safe to import from tests.
 */
export function isZeroAmount(value: string | number | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  const text = String(value);
  if (!/\d/.test(text)) return false;
  const numeric = Number(text.replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(numeric) && numeric === 0;
}
