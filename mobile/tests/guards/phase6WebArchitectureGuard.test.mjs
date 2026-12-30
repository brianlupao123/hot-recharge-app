import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { WEB_PATHS, LINKING_CONFIG } from '../../src/navigation/linkingConfig';
import { PRIMARY_TABS, MORE_ROUTE_NAMES } from '../../src/navigation/navItems';
import { previewConfig, assetIncludes } from '../../scripts/build-vercel-preview.cjs';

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
  // Vercel strips .html when cleanUrls is enabled. An extension in the
  // rewrite target can break direct visits even when in-app navigation works.
  assert.equal(config.cleanUrls, true);
  const routes = [LINKING_CONFIG.screens.Login, ...Object.values(WEB_PATHS)];
  assert.deepEqual(config.rewrites, [{ source: '/:page(' + routes.join('|') + ')', destination: '/' }]);
  const all = config.headers.find(entry => entry.source === '/(.*)').headers.map(header => header.key);
  for (const key of ['X-Content-Type-Options', 'Referrer-Policy', 'X-Frame-Options', 'Permissions-Policy']) {
    assert.ok(all.includes(key), `missing ${key}`);
  }
  const cached = config.headers.filter(entry => /_expo|assets/.test(entry.source));
  assert.equal(cached.length, 2);
  for (const entry of cached) assert.match(entry.headers[0].value, /immutable/);
});

test('the static preview inherits routing but cannot build against the live gateway', async () => {
  const config = JSON.parse(await mobile('vercel.json'));
  const preview = previewConfig(config);
  assert.equal(preview.cleanUrls, true);
  assert.deepEqual(preview.rewrites, config.rewrites);
  assert.deepEqual(preview.headers.slice(0, config.headers.length), config.headers);
  assert.equal(preview.buildCommand, null);
  assert.equal(preview.installCommand, null);
  assert.doesNotMatch(JSON.stringify(preview), /onrender\.com/);
  const policy = preview.headers.filter(rule => rule.source === '/(.*)')
    .flatMap(rule => rule.headers).find(header => header.key === 'Content-Security-Policy');
  assert.match(policy.value, /(?:^|;\s*)connect-src 'self'(?:;|$)/);
  assert.match(policy.value, /form-action 'none'/);
});

test('preview upload includes Expo package assets only under the exported assets tree', () => {
  assert.deepEqual(assetIncludes.trim().split('\n'), ['!assets/node_modules', '!assets/node_modules/**']);
});

test('source builds select the live gateway only for an explicit production target', async () => {
  const { buildCommand } = JSON.parse(await mobile('vercel.json'));
  assert.match(buildCommand, /^if \[ "\$VERCEL_ENV" = production \]; then /);
  assert.match(buildCommand, /npm run build:web; else node scripts\/build-vercel-preview\.cjs --dist; fi$/);
});

test('an isolated review cannot open the release APK from the landing page or modal', async () => {
  const landing = await mobile('src/screens/LandingScreen.tsx');
  assert.match(landing, /const openDownload = isolatedPreview \? undefined :/);
  assert.equal(landing.match(/onDownloadApkPress=\{openDownload\}/g)?.length, 2);
  const modal = await mobile('src/components/ApkDownloadQrModal.tsx');
  assert.match(modal, /if \(isolatedPreview\) return null/);
  const endpoints = await mobile('src/core/config/endpoints.ts');
  assert.match(endpoints, /isolatedPreview = SERVER_ROOT_URL === 'https:\/\/preview-gateway\.invalid'/);
});

test('an expired session shows a one-time plain-words notice on Landing and Sign In', async () => {
  const auth = await mobile('src/context/AuthContext.tsx');
  assert.match(auth, /sessionExpiredNotice/);
  assert.match(auth, /if \(session\.tokenExpired\) setSessionExpiredNotice\(true\)/);
  const landing = await mobile('src/screens/LandingScreen.tsx');
  assert.match(landing, /SESSION_ENDED_NOTICE/);
  assert.match(landing, /sessionExpiredNotice/);
  const login = await mobile('src/screens/LoginScreen.tsx');
  assert.match(login, /SESSION_ENDED_NOTICE/);
  assert.match(login, /vm\.sessionExpiredNotice/);
});
