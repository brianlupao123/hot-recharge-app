// Calculation of ZESA Tariff & KWh based on ZETDC Step Tariff
export function calculateZesaUnits(amountUsd: number): { kwh: number; tariffTier: string; breakdown: string } {
  // Approximate Lifeline stepped tariff
  // Tier 1 (Lifeline 1-50 kWh): ~$0.06 / kWh
  // Tier 2 (51-200 kWh): ~$0.12 / kWh
  // Tier 3 (>200 kWh): ~$0.19 / kWh
  let kwh = 0;
  const remaining = Math.max(0, Number.isFinite(amountUsd) ? amountUsd : 0);
  let tariffTier = 'Tier 1 (Lifeline Subsidized)';

  if (remaining <= 3.0) {
    kwh = remaining / 0.06;
    tariffTier = 'Tier 1 (Subsidized Lifeline)';
  } else if (remaining <= 21.0) {
    const tier1 = 50; // 50 * 0.06 = $3
    const tier2Amount = remaining - 3.0;
    const tier2Kwh = tier2Amount / 0.12;
    kwh = tier1 + tier2Kwh;
    tariffTier = 'Tier 2 (Standard Domestic)';
  } else {
    const tier1 = 50;
    const tier2 = 150; // 150 * 0.12 = $18
    const tier3Amount = remaining - 21.0;
    const tier3Kwh = tier3Amount / 0.19;
    kwh = tier1 + tier2 + tier3Kwh;
    tariffTier = 'Tier 3 (High-Usage Domestic)';
  }

  return {
    kwh: Math.round(kwh * 10) / 10,
    tariffTier,
    breakdown: `${Math.round(kwh * 10) / 10} kWh issued at ${tariffTier}`
  };
}
