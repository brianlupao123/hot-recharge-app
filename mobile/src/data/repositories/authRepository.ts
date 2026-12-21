import { productionBuild } from '../../core/config/endpoints';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { authApi, HttpError, TransportError } from '../../core/http/apiClient';
import { emptySession, getSession, readPrivate, setSession, writePrivate } from '../../core/storage/secureSessionStore';
import type { RegistrationDetails, Session, SessionMode, UserSession } from '../../domain/entities/session';
import type { IAuthRepository } from '../../domain/repositories/IAuthRepository';

type LocalAccount = { user: UserSession; salt: string; digest: string };
type AuthResponse = { user: UserSession; token: string };
const REGISTRY = 'hot_recharge_accounts_v2';
const LEGACY_REGISTRY = 'registered_users';
const PREVIEW_USER: UserSession = {
  id: 'USR-AU-001', name: 'Brian Lupao', phone: '0784529134', email: 'lupaobrian98@gmail.com',
  walletBalanceUsd: 142.5, walletBalanceZig: 2850
};
const previewAliases = new Set(['0784529134', 'brianlupao98@gmail.com', 'lupaobrian98@gmail.com', 'lupaob@africau.edu', 'brian']);
const attempts = new Map<string, { count: number; until: number }>();
let accountWrites = Promise.resolve();

function decorate(user: UserSession): UserSession {
  return { ...user, fullName: user.name, phoneNumber: user.phone };
}

function identifierValue(value: string) {
  return value.trim().toLowerCase().replace(/^\+263(?=\d+$)/, '0');
}

function pinDigest(pin: string, salt: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, salt + ':' + pin);
}

async function localRecord(user: UserSession, pin: string): Promise<LocalAccount> {
  const salt = Crypto.randomUUID();
  return { user, salt, digest: await pinDigest(pin, salt) };
}

async function readAccounts(): Promise<LocalAccount[]> {
  const stored = await readPrivate(REGISTRY);
  if (stored) return JSON.parse(stored);
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return [];
  const legacy = localStorage.getItem(LEGACY_REGISTRY);
  if (!legacy) return [];
  const records = await Promise.all((JSON.parse(legacy) as (UserSession & { pin: string })[])
    .filter(record => typeof record.pin === 'string')
    .map(({ pin, ...user }) => localRecord(user, pin)));
  await writePrivate(REGISTRY, JSON.stringify(records));
  localStorage.removeItem(LEGACY_REGISTRY);
  return records;
}

function saveLocalAccount(record: LocalAccount, replace: boolean) {
  const write = accountWrites.then(async () => {
    const accounts = await readAccounts();
    const matches = (account: LocalAccount) => account.user.email === record.user.email || account.user.phone === record.user.phone;
    if (!replace && accounts.some(matches)) throw new Error('An account with this phone number or email already exists.');
    await writePrivate(REGISTRY, JSON.stringify([...accounts.filter(account => !matches(account)), record]));
  });
  accountWrites = write.catch(() => undefined);
  return write;
}

async function useVerifiedSession(
  user: UserSession,
  token: string | null,
  mode: SessionMode = token ? 'authenticated' : 'offline_local',
  tokenExpired = false
) {
  const profile = decorate(user);
  await setSession({ user: profile, token, signedOut: false, pinVerified: true, mode, tokenExpired });
  return profile;
}

async function loginOffline(identifier: string, pin: string) {
  const accounts = await readAccounts();
  const match = accounts.find(account => [account.user.email, account.user.phone].includes(identifier));
  const preview = !match && previewAliases.has(identifier);
  const key = match?.user.id ?? (preview ? PREVIEW_USER.id : identifier);
  const now = Date.now();
  for (const [key, item] of attempts) if (item.until <= now) attempts.delete(key);
  const previous = attempts.get(key);
  if (previous && previous.count >= 5) throw new HttpError('Too many login attempts. Try again later.', 429, String(Math.ceil((previous.until - now) / 1000)));
  const digest = await pinDigest(pin, match?.salt ?? 'hot-preview-pin');
  const expected = preview ? await pinDigest('1234', 'hot-preview-pin') : match?.digest;
  if (!expected || digest !== expected) {
    const count = (previous?.count ?? 0) + 1;
    attempts.set(key, { count, until: count === 5 ? now + 900_000 : previous?.until ?? now + 900_000 });
    if (count === 5) throw new HttpError('Too many login attempts. Try again later.', 429, '900');
    throw new HttpError('Invalid credentials. Please verify your phone number/email and PIN.', 401, null);
  }
  attempts.delete(key);
  if (match?.user) {
    const mode: SessionMode = match.user.id.startsWith('LOCAL-') ? 'offline_local' : 'authenticated';
    return useVerifiedSession(match.user, null, mode, mode === 'authenticated');
  }
  return useVerifiedSession(PREVIEW_USER, null, 'preview', false);
}

export const AuthService: IAuthRepository & {
  getUser(): Promise<UserSession>;
  saveSession(user: UserSession, token: string): Promise<void>;
  preview(): Promise<void>;
  refreshProfile(): Promise<UserSession | null>;
} = {
  getSession,
  async getUser() {
    const session = await getSession();
    if (session.user) return session.user;
    if (session.signedOut) throw new Error('Sign in required.');
    return decorate(PREVIEW_USER);
  },
  async saveSession(user, token) {
    await useVerifiedSession(user, token.split('.').length === 3 ? token : null, 'authenticated', false);
  },
  async preview() {
    await setSession({ ...emptySession, user: decorate(PREVIEW_USER), mode: 'preview', signedOut: false, tokenExpired: false });
  },
  async login(identifier, pin) {
    const cleanId = identifierValue(identifier);
    const cleanPin = pin.trim();
    try {
      const { data } = await authApi.post<AuthResponse>('/login', { identifier: cleanId, pin: cleanPin }, false);
      if (!data?.user || !data.token) throw new Error('The gateway returned no session.');
      if (!productionBuild) await saveLocalAccount(await localRecord(data.user, cleanPin), true).catch(() => undefined);
      return await useVerifiedSession(data.user, data.token, 'authenticated', false);
    } catch (error) {
      if (productionBuild || !(error instanceof TransportError)) throw error;
      return loginOffline(cleanId, cleanPin);
    }
  },
  async register(name, phone, email, pin, extra?: RegistrationDetails) {
    const fields = { name: name.trim(), phone: identifierValue(phone), email: identifierValue(email), pin: pin.trim(),
      ...extra, accountType: extra?.accountType || 'Individuals' };
    try {
      const { data } = await authApi.post<AuthResponse>('/register', fields, false);
      if (!data?.user || !data.token) throw new Error('The gateway returned no session.');
      if (!productionBuild) await saveLocalAccount(await localRecord(data.user, fields.pin), true).catch(() => undefined);
      return await useVerifiedSession(data.user, data.token, 'authenticated', false);
    } catch (error) {
      if (productionBuild || !(error instanceof TransportError)) throw error;
      if (!fields.name || !/^07\d{8}$/.test(fields.phone) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)
        || !/^\d{4,12}$/.test(fields.pin) || !/^\d{2}-\d{5,8}-[A-Z]-\d{2}$/i.test(fields.nationalId ?? '')
        || !fields.termsAccepted || fields.captchaAnswer !== '7') throw new Error('Complete the registration fields and verification.');
      if (previewAliases.has(fields.email) || previewAliases.has(fields.phone)) throw new Error('An account with this phone number or email already exists.');
      const user: UserSession = { id: 'LOCAL-' + Crypto.randomUUID(), name: fields.name, phone: fields.phone, email: fields.email,
        walletBalanceUsd: 0, walletBalanceZig: 0, accountType: fields.accountType as UserSession['accountType'] };
      await saveLocalAccount(await localRecord(user, fields.pin), false);
      return useVerifiedSession(user, null, 'offline_local', false);
    }
  },
  async refreshProfile() {
    const session = await getSession();
    if (!session.token) return session.user;
    const { data } = await authApi.get<{ user: UserSession }>('/me');
    if ((await getSession()).token !== session.token) return null;
    const next: Session = { ...session, user: decorate(data.user) };
    await setSession(next);
    return next.user;
  },
  async unlockBiometrically() {
    const before = await getSession();
    if (!before.user || !before.pinVerified || before.signedOut) throw new Error('Sign in with your PIN to enable biometric unlock.');
    if (Platform.OS === 'web') throw new Error('Biometric unlock is available on supported Android and iOS devices.');
    const device = await import('expo-local-authentication');
    if (!await device.hasHardwareAsync() || !await device.isEnrolledAsync()) throw new Error('Set up biometrics in your device settings first.');
    const result = await device.authenticateAsync({ promptMessage: 'Unlock HOT Recharge', disableDeviceFallback: true, biometricsSecurityLevel: 'strong' });
    const after = await getSession();
    if (!result.success || after.user?.id !== before.user.id || !after.pinVerified || after.signedOut) throw new Error('Biometric verification was not completed.');
    return after.user;
  },
  logout() {
    return setSession({ ...emptySession, signedOut: true, mode: undefined, tokenExpired: false });
  }
};
