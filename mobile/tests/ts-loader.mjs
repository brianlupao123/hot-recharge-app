import { access, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('../node_modules/typescript');

const STUB_MODULES = {
  'expo-crypto': `
    import { createHash, randomBytes, randomUUID } from 'node:crypto';
    export const CryptoDigestAlgorithm = { SHA256: 'SHA-256' };
    export async function digestStringAsync(_algorithm, value) {
      return createHash('sha256').update(String(value)).digest('hex');
    }
    export function getRandomBytes(length) {
      return new Uint8Array(randomBytes(length));
    }
    export { randomUUID };
  `,
  'expo-secure-store': `
    const mem = new Map();
    export const __mem = mem;
    export function __reset() { mem.clear(); }
    export async function isAvailableAsync() { return globalThis.__SECURE_STORE_AVAILABLE__ ?? true; }
    export async function getItemAsync(k) { return mem.get(k) ?? null; }
    export async function setItemAsync(k, v) { mem.set(k, String(v)); }
    export async function deleteItemAsync(k) { mem.delete(k); }
  `,
  'expo-local-authentication': `
    export async function hasHardwareAsync() { return false; }
    export async function isEnrolledAsync() { return false; }
    export async function authenticateAsync() { return { success: false }; }
  `,
  'react-native': `
    export const Platform = { OS: 'android' };
    export const Alert = { alert: () => {} };
    export const Clipboard = { setString: () => {} };
    export const Share = { share: async () => {} };
  `,
  '@react-native-async-storage/async-storage': `
    const store = new Map();
    export default {
      __store: store,
      async getItem(k) { return store.has(k) ? store.get(k) : null; },
      async setItem(k, v) { if (globalThis.__FAIL_STORAGE_SET__) throw new Error('QuotaExceededError: Device storage full'); store.set(k, String(v)); },
      async removeItem(k) { store.delete(k); },
      async multiRemove(keys) { for (const k of keys) store.delete(k); },
      async clear() { store.clear(); }
    };
  `
};

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

export async function resolve(specifier, context, nextResolve) {
  if (Object.prototype.hasOwnProperty.call(STUB_MODULES, specifier)) {
    return { url: 'hotstub:' + specifier, shortCircuit: true };
  }
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
    const parentDir = path.dirname(fileURLToPath(context.parentURL));
    const base = path.resolve(parentDir, specifier);
    for (const candidate of [base, base + '.ts', base + '.tsx', path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
      if (await exists(candidate)) {
        const statCheck = !candidate.endsWith('.ts') && !candidate.endsWith('.tsx') && !candidate.endsWith('.mjs') && !candidate.endsWith('.js');
        if (statCheck) continue;
        return { url: pathToFileURL(candidate).href, shortCircuit: true };
      }
    }
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('hotstub:')) {
    const name = url.slice('hotstub:'.length);
    return { format: 'module', source: STUB_MODULES[name], shortCircuit: true };
  }
  if (url.startsWith('file:') && (url.endsWith('.ts') || url.endsWith('.tsx'))) {
    const filename = fileURLToPath(url);
    const raw = await readFile(filename, 'utf8');
    const transpiled = ts.transpileModule(raw, {
      fileName: filename,
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true
      }
    });
    return { format: 'module', source: transpiled.outputText, shortCircuit: true };
  }
  return nextLoad(url, context);
}
