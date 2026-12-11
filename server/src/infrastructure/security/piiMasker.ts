const secretField = /^(?:pin|pinserial|pin(?:hash|salt)|password|accesstoken|refreshtoken|token|authorization|cookie|setcookie|accesscode|clientsecret|signature)$/i;

export function maskPii(text: string): string {
  return text
    .replace(/\b([\w.+%'-])[\w.+%'-]*@([\w.-]+\.[a-z]{2,})\b/gi, '$1***@$2')
    .replace(/\b(\d{2})-\d{5,8}-([a-z])-([0-9]{2})\b/gi, '$1-*****-$2-$3')
    .replace(/(?<!\d)(\+?2637\d|07\d)\d{4,5}(\d{3})(?!\d)/g, '$1****$2')
    .replace(/\bBearer\s+[\w.+/~=-]+/gi, 'Bearer [redacted]');
}

export function sanitizeLog(value: unknown): unknown {
  if (typeof value === 'string') return maskPii(value);
  if (Array.isArray(value)) return value.map(sanitizeLog);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value)
      .filter(([key]) => !secretField.test(key.replace(/[^a-z]/gi, '')))
      .map(([key, entry]) => [maskPii(key), sanitizeLog(entry)]));
  }
  return value;
}
