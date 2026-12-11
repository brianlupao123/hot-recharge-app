export function carrierPrefixResolver(target: string) {
  const number = target.replace(/[^0-9]/g, '').replace(/^(?:00)?263/, '0');
  if (/^07[78]/.test(number)) return 'Econet';
  if (number.startsWith('071')) return 'NetOne';
  if (number.startsWith('073')) return 'Telecel';
  if (number.startsWith('024')) return 'TelOne';
  return 'Unknown';
}
