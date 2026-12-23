import { createHmac, timingSafeEqual } from 'node:crypto';
import type { DbUser } from '../../domain/entities/ledger';

function sign(segment: string, secret: string): Buffer {
  return createHmac('sha256', secret).update(segment).digest();
}

export function generateToken(userId: string, secret: string, lifetimeSeconds = 30 * 86400) {
  const head = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const iat = Math.floor(Date.now() / 1000);
  const body = Buffer.from(JSON.stringify({ sub: userId, iat, exp: iat + lifetimeSeconds })).toString('base64url');
  return head + '.' + body + '.' + sign(head + '.' + body, secret).toString('base64url');
}

export function verifyToken(token: string, secret: string, maxAgeSeconds?: number): string | undefined {
  if (!/^[\w-]+\.[\w-]+\.[\w-]{43}$/.test(token) || token.length > 2048) return;
  try {
    const [head, body, signature] = token.split('.');
    const expected = sign(head + '.' + body, secret);
    const actual = Buffer.from(signature, 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return;
    const header = JSON.parse(Buffer.from(head, 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (maxAgeSeconds && (!Number.isSafeInteger(payload.iat) || payload.iat > now ||
        payload.exp - payload.iat > maxAgeSeconds || now - payload.iat >= maxAgeSeconds)) return;
    if (header.alg === 'HS256' && typeof payload.sub === 'string'
        && Number.isSafeInteger(payload.exp) && payload.exp > Math.floor(Date.now() / 1000)) return payload.sub;
  } catch {
    return;
  }
}

export function publicUser(user: DbUser, includeLastLogin = true) {
  const { id, name, phone, email, walletBalanceUsd, walletBalanceZig, createdAt, lastLogin, accountType } = user;
  return { id, name, phone, email, walletBalanceUsd, walletBalanceZig, createdAt, ...(includeLastLogin ? { lastLogin } : {}), accountType };
}
