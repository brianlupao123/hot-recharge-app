/** What is actually drawn. */
export type Mode = 'dark' | 'sunlight';
/** What the person chose. `system` follows the device light/dark setting. */
export type ThemePreference = 'system' | 'dark' | 'sunlight';

/** Pure so it can be tested without React Native: Match Device maps a light device to Sunlight, anything else to Dark. */
export function resolveMode(preference: ThemePreference, deviceScheme: string | null | undefined): Mode {
  if (preference === 'system') return deviceScheme === 'light' ? 'sunlight' : 'dark';
  return preference;
}
