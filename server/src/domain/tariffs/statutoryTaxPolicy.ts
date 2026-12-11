import { STOCK_ACCOUNT } from '../../config/constants';

export function isUtilityAccount(accountTypeId: number): boolean {
  return accountTypeId === STOCK_ACCOUNT.ZIG_UTILITY || accountTypeId === STOCK_ACCOUNT.USD_UTILITY;
}

export function accountCurrency(accountTypeId: number): 'USD' | 'ZiG' {
  return accountTypeId === STOCK_ACCOUNT.USD || accountTypeId === STOCK_ACCOUNT.USD_UTILITY ? 'USD' : 'ZiG';
}

export function statutoryTaxPolicy(grossCents: number, accountTypeId: number) {
  if (![1, 2, 3, 4].includes(accountTypeId) || !Number.isSafeInteger(grossCents) || grossCents < 0) {
    throw new RangeError('A valid StockAccount and gross amount in minor units are required.');
  }
  const zeroRated = isUtilityAccount(accountTypeId);
  const vatCents = zeroRated ? 0 : Math.round(grossCents * 15 / 115);
  return {
    vatRate: zeroRated ? 0 : 0.15,
    vatCents,
    vatAmount: vatCents / 100,
    netCents: grossCents - vatCents,
    taxCategory: zeroRated ? 'STATUTORY_UTILITY_ZERO_RATED' : 'STANDARD_TELECOM'
  } as const;
}
