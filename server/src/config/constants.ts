export const TIMEZONE = 'Africa/Harare';
export const STOCK_ACCOUNT = { ZIG: 1, ZIG_UTILITY: 2, USD: 3, USD_UTILITY: 4 } as const;

export const USD_MIN = 0.10;
export const USD_MAX = 10_000;
export const ZIG_MIN = 5;
export const ZIG_MAX = 10_000_000;
export const RECHARGE_LIMITS = {
  USD: { minimum: USD_MIN, maximum: USD_MAX },
  ZiG: { minimum: ZIG_MIN, maximum: ZIG_MAX }
} as const;

export const REQUESTS_PER_MINUTE = { register: 8, login: 15, recharge: 45, global: 120 } as const;
