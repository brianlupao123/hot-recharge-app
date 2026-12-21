import { productionBuild } from '../config/endpoints';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { Session } from '../../domain/entities/session';

const SESSION_KEY = 'hot_recharge_session_v2';
const LEGACY_KEYS = ['hot_recharge_user', 'hot_recharge_token', '@hot_recharge_session_token', 'hot_recharge_logged_out'];
export const emptySession: Session = { user: null, token: null, pinVerified: false, signedOut: false };

function isWebStorage() {
  return Platform.OS === 'web' && typeof localStorage !== 'undefined';
}

async function hasSecureStore() {
  return Platform.OS !== 'web' && await SecureStore.isAvailableAsync().catch(() => false);
}

export async function readPrivate(key: string) {
  if (isWebStorage()) return localStorage.getItem(key);
  if (await hasSecureStore()) return SecureStore.getItemAsync(key);
  return AsyncStorage.getItem(key);
}

export async function writePrivate(key: string, value: string) {
  if (isWebStorage()) localStorage.setItem(key, value);
  else if (await hasSecureStore()) await SecureStore.setItemAsync(key, value);
  else await AsyncStorage.setItem(key, value);
}

let current: Session | undefined;
let loading: Promise<Session> | undefined;
let writes = Promise.resolve();
const listeners = new Set<(session: Session) => void>();

async function loadSession(): Promise<Session> {
  try {
    // Release sessions persist only in native secure storage. Never revive
    // legacy web or unprotected bearer tokens on a shared device.
    if (productionBuild) {
      if (isWebStorage()) {
        [SESSION_KEY, ...LEGACY_KEYS].forEach(key => localStorage.removeItem(key));
      } else await AsyncStorage.multiRemove([SESSION_KEY, ...LEGACY_KEYS]);
      if (!await hasSecureStore()) return emptySession;
      const saved = await SecureStore.getItemAsync(SESSION_KEY);
      return saved ? JSON.parse(saved) : emptySession;
    }
    const saved = await readPrivate(SESSION_KEY);
    if (saved) return JSON.parse(saved);
    const [user, token, , signedOut] = await Promise.all(LEGACY_KEYS.map(key =>
      isWebStorage() ? localStorage.getItem(key) : AsyncStorage.getItem(key)));
    return signedOut === 'true' ? { ...emptySession, signedOut: true }
      : user && token && token.split('.').length === 3 ? { ...emptySession, user: JSON.parse(user), token } : emptySession;
  } catch {
    return emptySession;
  }
}

export function getSession(): Promise<Session> {
  if (current) return Promise.resolve(current);
  loading ??= loadSession().then(session => current ??= session);
  return loading;
}

export function setSession(session: Session) {
  current = session;
  for (const listener of listeners) listener(session);
  const write = writes.then(async () => {
    if (productionBuild) {
      if (await hasSecureStore()) await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
    } else await writePrivate(SESSION_KEY, JSON.stringify(session));
    if (isWebStorage()) LEGACY_KEYS.forEach(key => localStorage.removeItem(key));
    else await AsyncStorage.multiRemove(LEGACY_KEYS);
  });
  writes = write.catch(() => undefined);
  return write;
}

export function subscribeToSession(listener: (session: Session) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export async function expireSession(bearer: string) {
  const session = await getSession();
  if (session.token !== bearer) return;
  if (session.user) {
    // Keep the customer identity and scope intact while blocking unauthenticated retries
    await setSession({
      ...session,
      token: null,
      tokenExpired: true,
      signedOut: false
    });
    return;
  }
  await setSession({ ...emptySession, signedOut: true, mode: undefined, tokenExpired: false });
}
