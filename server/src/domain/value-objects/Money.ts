import { RECHARGE_LIMITS } from '../../config/constants';

export type Currency = keyof typeof RECHARGE_LIMITS;
export type ProductRechargeBounds = { minimumRecharge?: number; maxRecharge?: number };

export class Money {
  private constructor(public readonly cents: number, public readonly currency: Currency) {
    Object.freeze(this);
  }

  static minorUnits(amount: number): number {
    const scaled = amount * 100;
    const cents = Math.round(scaled);
    if (typeof amount !== 'number' || !Number.isSafeInteger(cents)
        || Math.abs(scaled - cents) > Number.EPSILON * Math.max(1, Math.abs(scaled)) * 2) {
      throw new RangeError('Amount must be a finite number with at most two decimal places.');
    }
    return cents;
  }

  static recharge(amount: number, currency: Currency, bounds: ProductRechargeBounds = {}): Money {
    if (currency !== 'USD' && currency !== 'ZiG') throw new RangeError('Invalid currency. Must be USD or ZiG.');
    const cents = Money.minorUnits(amount);
    const limits = RECHARGE_LIMITS[currency];
    const min = Math.max(limits.minimum, bounds.minimumRecharge ?? limits.minimum);
    const max = Math.min(limits.maximum, bounds.maxRecharge ?? limits.maximum);
    if (cents < Math.ceil(min * 100 - 1e-7) || cents > Math.floor(max * 100 + 1e-7)) {
      throw new RangeError(`Invalid amount. Recharge must be between ${min.toFixed(2)} and ${max.toFixed(2)} ${currency}.`);
    }
    return new Money(cents, currency);
  }

  get amount(): number {
    return this.cents / 100;
  }
}
