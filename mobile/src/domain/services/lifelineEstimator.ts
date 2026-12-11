export function lifelineEstimator(amount: number) {
  const value = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const kwh = value <= 3 ? value / 0.06 : value <= 21 ? 50 + (value - 3) / 0.12 : 200 + (value - 21) / 0.19;
  const tariffTier = value <= 3 ? 'Tier 1 (Subsidized Lifeline)' : value <= 21 ? 'Tier 2 (Standard Domestic)' : 'Tier 3 (High-Usage Domestic)';
  return { amount: value, kwh: Math.round(kwh * 10) / 10, tariffTier };
}
