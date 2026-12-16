import AsyncStorage from '@react-native-async-storage/async-storage';

const pending = new Map<string, Promise<unknown>>();
const backupKey = (key: string) => key + ':bak';

/**
 * Reads local JSON state with automatic fallback to the shadow backup copy
 * if the primary entry was corrupted or partially written under low storage.
 */
export async function readLocal<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (raw) {
      try {
        return JSON.parse(raw) as T;
      } catch {
        // Primary entry corrupted; recover from shadow backup below.
      }
    }
  } catch {
    // Storage read failure; attempt shadow backup recovery below.
  }

  try {
    const bak = await AsyncStorage.getItem(backupKey(key));
    if (bak) {
      const recovered = JSON.parse(bak) as T;
      await AsyncStorage.setItem(key, bak).catch(() => undefined);
      return recovered;
    }
  } catch {
    // Shadow backup unavailable or corrupted; return safe fallback.
  }

  return fallback;
}

export function updateLocal<T>(key: string, fallback: T, project: (value: T) => T | Promise<T>) {
  const next = (pending.get(key) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    const current = await readLocal(key, fallback);
    const value = await project(current);
    const serialized = JSON.stringify(value);
    await AsyncStorage.setItem(key, serialized);
    await AsyncStorage.setItem(backupKey(key), serialized).catch(() => undefined);
    return value;
  });
  pending.set(key, next);
  const release = () => { if (pending.get(key) === next) pending.delete(key); };
  void next.then(release, release);
  return next;
}

export async function removeLocal(key: string): Promise<void> {
  const run = (pending.get(key) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    await AsyncStorage.multiRemove([key, backupKey(key)]);
  });
  pending.set(key, run);
  const release = () => { if (pending.get(key) === run) pending.delete(key); };
  void run.then(release, release);
  return run;
}
