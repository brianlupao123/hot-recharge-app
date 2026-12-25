import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { WEB_PATHS, LINKING_CONFIG } from '../../src/navigation/linkingConfig';
import { PRIMARY_TABS, MORE_ROUTE_NAMES } from '../../src/navigation/navItems';

const here = path.dirname(fileURLToPath(import.meta.url));
const mobile = file => readFile(path.resolve(here, '../..', file), 'utf8');

test('every screen in the signed-in app has its own web address', () => {
  const routes = [...PRIMARY_TABS.map(tab => tab.name), 'More', ...MORE_ROUTE_NAMES];
  for (const name of new Set(routes)) {
    assert.ok(WEB_PATHS[name], `no web address for "${name}"`);
  }
  assert.deepEqual(Object.keys(LINKING_CONFIG.screens), ['Landing', 'Login', 'MainTabs']);
});

test('web addresses are unique, lowercase and readable', () => {
  const paths = Object.values(WEB_PATHS);
  assert.equal(new Set(paths).size, paths.length, 'two screens share one address');
  for (const p of paths) assert.match(p, /^[a-z]+(?:-[a-z]+)*$/, `"${p}" should be lowercase words joined by hyphens`);
});

test('signed-out visitors cannot open an app address, and signed-in users skip the public page', async () => {
  const linking = await mobile('src/navigation/linking.ts');
  assert.match(linking, /Platform\.OS !== 'web'\) return undefined/);
  assert.match(linking, /!signedIn && target === 'MainTabs'\) return undefined/);
  assert.match(linking, /signedIn && \(target === 'Landing' \|\| target === 'Login'\)/);
  const app = await mobile('App.tsx');
  assert.match(app, /linking=\{buildLinking\(Boolean\(user\)\)\}/);
  // The saved session must load before the address is read, or signed-in visitors land on Home instead of the page they opened.
  assert.ok(app.indexOf('if (isLoading) return') !== -1 && app.indexOf('if (isLoading) return') < app.indexOf('<NavigationContainer'));
});

test('public web page has a description, theme colour, manifest and a readable no-JavaScript message', async () => {
  const html = await mobile('public/index.html');
  assert.match(html, /<title>HOT Recharge Zimbabwe<\/title>/);
  assert.match(html, /name="description"/);
  assert.match(html, /name="theme-color"/);
  assert.match(html, /rel="manifest"/);
  assert.match(html, /<noscript>[\s\S]*JavaScript[\s\S]*<\/noscript>/);
  assert.match(html, /<div id="root"><\/div>/);
  const manifest = JSON.parse(await mobile('public/manifest.webmanifest'));
  assert.equal(manifest.start_url, '/home');
  assert.ok(manifest.icons.length >= 1);
});

test('public page makes no claim the app cannot back up, and its sample purchase is labelled as an example', async () => {
  const hero = await mobile('src/components/landing/LandingHero.tsx');
  for (const claim of [/Service is running/, /Zero Delays/, /20-second/, /EcoCash and OneMoney/, /Live Recharge Flow/, /encrypted offline vault/, />VERIFIED</]) {
    assert.doesNotMatch(hero, claim, `unbacked claim is back: ${claim}`);
  }
  assert.match(hero, /Example purchase/);
  assert.match(hero, />EXAMPLE</);
  assert.match(hero, /XXXX · XXXX · XXXX · XXXX · XXXX/);
});

test('hosting config keeps the single-page fallback and adds security and cache headers', async () => {
  const config = JSON.parse(await mobile('vercel.json'));
  assert.deepEqual(config.rewrites, [{ source: '/(.*)', destination: '/index.html' }]);
  const all = config.headers.find(entry => entry.source === '/(.*)').headers.map(header => header.key);
  for (const key of ['X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy']) {
    assert.ok(all.includes(key), `missing ${key}`);
  }
  const cached = config.headers.filter(entry => /_expo|assets/.test(entry.source));
  assert.equal(cached.length, 2);
  for (const entry of cached) assert.match(entry.headers[0].value, /immutable/);
});
