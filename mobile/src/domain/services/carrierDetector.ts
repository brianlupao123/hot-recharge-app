export function carrierDetector(number: string) {
  const digits = number.replace(/\D/g, '').replace(/^(?:00)?263/, '0');
  if (/^07[78]/.test(digits)) return 'Econet';
  if (digits.startsWith('071')) return 'NetOne';
  if (digits.startsWith('073')) return 'Telecel';
  if (digits.startsWith('024')) return 'TelOne';
  return 'Unknown';
}
