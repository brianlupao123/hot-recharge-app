/**
 * Web addresses for every screen, so each page has its own URL: refresh keeps you on the page, the browser
 * Back button works, and a page can be bookmarked or shared. Pure data: safe to import from tests.
 *
 * Signed-out visitors who open an app address are sent to the public page (see linking.ts).
 * The server still decides what each account may do; a URL grants nothing.
 */
export const WEB_PATHS = {
  Dashboard: 'home',
  ZESA: 'zesa',
  Airtime: 'airtime',
  Vault: 'vault',
  More: 'more',
  Wallet: 'wallet',
  Utilities: 'telone-nyaradzo',
  Fleet: 'fleet',
  Analytics: 'reports',
  Agent: 'reseller-pos',
  Catalog: 'products',
  Manual: 'manual',
  Settings: 'settings'
} as const;

export const LINKING_CONFIG = {
  screens: {
    Landing: '',
    Login: 'sign-in',
    MainTabs: {
      screens: WEB_PATHS
    }
  }
};
