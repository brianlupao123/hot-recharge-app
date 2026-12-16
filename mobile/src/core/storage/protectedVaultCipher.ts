import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY_PREFIX = 'hot_vault_key_v1_';
const CIPHER_PREFIX = 'enc:v1:';

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

export function sha256Bytes(input: Uint8Array): Uint8Array {
  const paddedLen = Math.ceil((input.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(input);
  padded[input.length] = 0x80;

  const bitLen = input.length * 8;
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, hi, false);
  view.setUint32(paddedLen - 4, lo, false);

  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ]);
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) outView.setUint32(i * 4, H[i], false);
  return out;
}

export function hmacSha256Bytes(key: Uint8Array, message: Uint8Array): Uint8Array {
  const normalized = key.length > 64 ? sha256Bytes(key) : key;
  const oPad = new Uint8Array(64);
  const iPad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    const k = normalized[i] ?? 0;
    oPad[i] = k ^ 0x5c;
    iPad[i] = k ^ 0x36;
  }
  const inner = new Uint8Array(64 + message.length);
  inner.set(iPad, 0);
  inner.set(message, 64);
  const innerHash = sha256Bytes(inner);

  const outer = new Uint8Array(64 + 32);
  outer.set(oPad, 0);
  outer.set(innerHash, 64);
  return sha256Bytes(outer);
}

const utf8Encode = (text: string): Uint8Array => {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(text);
  const escaped = unescape(encodeURIComponent(text));
  const bytes = new Uint8Array(escaped.length);
  for (let i = 0; i < escaped.length; i++) bytes[i] = escaped.charCodeAt(i);
  return bytes;
};

const utf8Decode = (bytes: Uint8Array): string => {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
  let raw = '';
  for (let i = 0; i < bytes.length; i++) raw += String.fromCharCode(bytes[i]);
  return decodeURIComponent(escape(raw));
};

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function fromHex(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, item) => sum + item.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function scopeKeyName(scope: string): string {
  return KEY_PREFIX + scope.replace(/[^A-Za-z0-9._-]/g, '_');
}

export async function isNativeVaultEncryptionAvailable(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  return SecureStore.isAvailableAsync().catch(() => false);
}

async function getOrCreateScopeKey(scope: string, createIfMissing: boolean): Promise<Uint8Array | null> {
  if (!(await isNativeVaultEncryptionAvailable())) return null;
  const keyName = scopeKeyName(scope);
  const existing = await SecureStore.getItemAsync(keyName);
  if (existing && /^[0-9a-f]{64}$/i.test(existing)) {
    return fromHex(existing);
  }
  if (!createIfMissing) return null;
  const entropy = utf8Encode(`${Crypto.randomUUID()}:${Crypto.randomUUID()}:${Date.now()}:${Math.random()}`);
  const freshHex = toHex(sha256Bytes(entropy));
  await SecureStore.setItemAsync(keyName, freshHex);
  return fromHex(freshHex);
}

function deriveSubkeys(masterKey: Uint8Array, scope: string) {
  return {
    encKey: hmacSha256Bytes(masterKey, utf8Encode('enc-v1:' + scope)),
    macKey: hmacSha256Bytes(masterKey, utf8Encode('mac-v1:' + scope))
  };
}

function xorCtrStream(encKey: Uint8Array, iv: Uint8Array, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(payload.length);
  const counter = new Uint8Array(4);
  const counterView = new DataView(counter.buffer);
  for (let offset = 0, block = 0; offset < payload.length; offset += 32, block++) {
    counterView.setUint32(0, block, false);
    const keystream = hmacSha256Bytes(encKey, concatBytes(iv, counter));
    const end = Math.min(32, payload.length - offset);
    for (let i = 0; i < end; i++) {
      out[offset + i] = payload[offset + i] ^ keystream[i];
    }
  }
  return out;
}

export async function encryptVaultSecret(plaintext: string, scope: string): Promise<string | undefined> {
  if (!plaintext) return undefined;
  const masterKey = await getOrCreateScopeKey(scope, true);
  if (!masterKey) return undefined;

  const iv = sha256Bytes(utf8Encode(`${Crypto.randomUUID()}:${Date.now()}:${Math.random()}`)).slice(0, 16);
  const { encKey, macKey } = deriveSubkeys(masterKey, scope);
  const cipher = xorCtrStream(encKey, iv, utf8Encode(plaintext));
  const mac = hmacSha256Bytes(macKey, concatBytes(utf8Encode('v1:' + scope + ':'), iv, cipher));
  return `${CIPHER_PREFIX}${toHex(iv)}:${toHex(cipher)}:${toHex(mac)}`;
}

export async function decryptVaultSecret(value: string | undefined, scope: string): Promise<string | undefined> {
  if (!value) return undefined;
  if (!value.startsWith(CIPHER_PREFIX)) {
    return value;
  }
  const masterKey = await getOrCreateScopeKey(scope, false);
  if (!masterKey) return undefined;

  const parts = value.slice(CIPHER_PREFIX.length).split(':');
  if (parts.length !== 3) return undefined;
  const iv = fromHex(parts[0]);
  const cipher = fromHex(parts[1]);
  const mac = fromHex(parts[2]);
  if (!iv || iv.length !== 16 || !cipher || !mac || mac.length !== 32) return undefined;

  const { encKey, macKey } = deriveSubkeys(masterKey, scope);
  const expectedMac = hmacSha256Bytes(macKey, concatBytes(utf8Encode('v1:' + scope + ':'), iv, cipher));
  if (!constantTimeEqual(mac, expectedMac)) return undefined;

  return utf8Decode(xorCtrStream(encKey, iv, cipher));
}

export async function destroyVaultScopeKey(scope: string): Promise<void> {
  if (Platform.OS === 'web') return;
  if (typeof SecureStore.deleteItemAsync === 'function') {
    await SecureStore.deleteItemAsync(scopeKeyName(scope)).catch(() => undefined);
  }
}
