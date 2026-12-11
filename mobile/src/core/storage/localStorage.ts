import AsyncStorage from '@react-native-async-storage/async-storage';

const pending = new Map<string, Promise<unknown>>();

export async function readLocal<T>(key: string, fallback: T): Promise<T> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; }
  catch { return fallback; }
}

export function updateLocal<T>(key: string, fallback: T, project: (value: T) => T | Promise<T>) {
  const next = (pending.get(key) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    const value = await project(await readLocal(key, fallback));
    await AsyncStorage.setItem(key, JSON.stringify(value));
    return value;
  });
  pending.set(key, next);
  const release = () => { if (pending.get(key) === next) pending.delete(key); };
  void next.then(release, release);
  return next;
}
