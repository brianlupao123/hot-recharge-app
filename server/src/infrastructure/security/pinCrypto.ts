import { pbkdf2, pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const pbkdf2Async = promisify(pbkdf2);

export const PIN_ITERATIONS = 100_000;
export const LEGACY_PIN_ITERATIONS = 10_000;

const MAX_CONCURRENT_PIN_JOBS = 16;
const MAX_QUEUED_PIN_JOBS = 500;
let activePinJobs = 0;
const waitQueue: Array<() => void> = [];

async function withBoundedPinSlot<T>(task: () => Promise<T>): Promise<T> {
  if (activePinJobs >= MAX_CONCURRENT_PIN_JOBS) {
    if (waitQueue.length >= MAX_QUEUED_PIN_JOBS) {
      const busy: any = new Error('Authentication service is busy. Please retry momentarily.');
      busy.status = 503;
      throw busy;
    }
    await new Promise<void>((resolve) => waitQueue.push(resolve));
  }
  activePinJobs++;
  try {
    return await task();
  } finally {
    activePinJobs--;
    const next = waitQueue.shift();
    if (next) next();
  }
}

export function hashPin(pin: string, salt = randomBytes(16).toString('hex'), iterations = PIN_ITERATIONS) {
  return { salt, pinHash: pbkdf2Sync(pin, salt, iterations, 32, 'sha256').toString('hex'), pinIterations: iterations };
}

export function verifyPin(pin: string, salt: string, digest: string, iterations = LEGACY_PIN_ITERATIONS): boolean {
  if (!/^[a-f0-9]{64}$/i.test(digest) || ![LEGACY_PIN_ITERATIONS, PIN_ITERATIONS].includes(iterations)) return false;
  const actual = Buffer.from(hashPin(pin, salt, iterations).pinHash, 'hex');
  return timingSafeEqual(actual, Buffer.from(digest, 'hex'));
}

export async function hashPinAsync(pin: string, salt = randomBytes(16).toString('hex'), iterations = PIN_ITERATIONS) {
  return withBoundedPinSlot(async () => {
    const derived = await pbkdf2Async(pin, salt, iterations, 32, 'sha256');
    return { salt, pinHash: derived.toString('hex'), pinIterations: iterations };
  });
}

export async function verifyPinAsync(pin: string, salt: string, digest: string, iterations = LEGACY_PIN_ITERATIONS): Promise<boolean> {
  if (!/^[a-f0-9]{64}$/i.test(digest) || ![LEGACY_PIN_ITERATIONS, PIN_ITERATIONS].includes(iterations)) return false;
  return withBoundedPinSlot(async () => {
    const derived = await pbkdf2Async(pin, salt, iterations, 32, 'sha256');
    const expected = Buffer.from(digest, 'hex');
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  });
}

export function getPinWorkerMetrics() {
  return { active: activePinJobs, queued: waitQueue.length, maxConcurrent: MAX_CONCURRENT_PIN_JOBS };
}
