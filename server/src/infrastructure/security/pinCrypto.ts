import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

export const PIN_ITERATIONS = 100_000;
export const LEGACY_PIN_ITERATIONS = 10_000;

export function hashPin(pin: string, salt = randomBytes(16).toString('hex'), iterations = PIN_ITERATIONS) {
  return { salt, pinHash: pbkdf2Sync(pin, salt, iterations, 32, 'sha256').toString('hex'), pinIterations: iterations };
}

export function verifyPin(pin: string, salt: string, digest: string, iterations = LEGACY_PIN_ITERATIONS): boolean {
  if (!/^[a-f0-9]{64}$/i.test(digest) || ![LEGACY_PIN_ITERATIONS, PIN_ITERATIONS].includes(iterations)) return false;
  const actual = Buffer.from(hashPin(pin, salt, iterations).pinHash, 'hex');
  return timingSafeEqual(actual, Buffer.from(digest, 'hex'));
}
