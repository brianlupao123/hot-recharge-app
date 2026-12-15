import type { Currency, RechargeInput } from '../entities/recharge';

export function rechargeProblems(input: { target: string; amount: string; currency: Currency; productId: number }) {
  const problems: { target?: string; amount?: string } = {};
  const meter = [24, 41].includes(input.productId);
  const phone = [100, 200, 110, 101, 102, 103, 6, 7, 8, 16, 35, 47, 111].includes(input.productId);
  if (meter && !/^\d{11}$/.test(input.target.trim())) problems.target = 'Enter an 11-digit ZESA meter number.';
  else if (phone && !/^(?:0|\+263)7\d{8}$/.test(input.target.trim())) problems.target = 'Enter a Zimbabwean mobile number.';
  else if (!input.target.trim()) problems.target = 'Enter the account or phone number to recharge.';
  const value = Number(input.amount);
  const [min, max] = input.currency === 'USD' ? [0.1, 10_000] : [5, 10_000_000];
  if (!/^\d+(?:\.\d{1,2})?$/.test(input.amount.trim()) || value < min || value > max) {
    problems.amount = 'Enter an amount from ' + min.toLocaleString() + ' to ' + max.toLocaleString() + ' ' + input.currency + '.';
  }
  return problems;
}

export type DebitReview = Pick<RechargeInput, 'productId' | 'target' | 'amount' | 'currency'> & {
  service: string;
  paymentMethod: string;
  recipient?: string;
  accountTypeId?: number;
};

export function debitAccount(review: DebitReview) {
  const id = review.accountTypeId ?? ((review.currency === 'USD' ? 3 : 1) + Number([15, 24, 41, 42].includes(review.productId)));
  const name = ['', 'ZiG', 'ZiG Utility', 'USD', 'USD Utility'][id];
  return { id, name, isUtility: id === 2 || id === 4 };
}
