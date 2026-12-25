import { Platform } from 'react-native';
import { getStateFromPath, type LinkingOptions, type ParamListBase } from '@react-navigation/native';
import { LINKING_CONFIG } from './linkingConfig';

/**
 * URL handling for the web build. Native builds do not use it.
 *
 * - Signed out and opening an app address (for example /vault): show the public page instead.
 * - Signed in and opening the public address (/ or /sign-in): go straight to Home.
 */
export function buildLinking(signedIn: boolean): LinkingOptions<ParamListBase> | undefined {
  if (Platform.OS !== 'web') return undefined;
  return {
    prefixes: [],
    config: LINKING_CONFIG as unknown as LinkingOptions<ParamListBase>['config'],
    getStateFromPath: (path, options) => {
      const state = getStateFromPath(path, options);
      const target = state?.routes[0]?.name;
      if (!signedIn && target === 'MainTabs') return undefined;
      if (signedIn && (target === 'Landing' || target === 'Login')) return { routes: [{ name: 'MainTabs' }] };
      return state;
    }
  };
}
