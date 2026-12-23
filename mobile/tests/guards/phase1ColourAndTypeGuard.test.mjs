import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { Tokens } from '../../src/theme/tokens';
import { sunlightVendorTheme } from '../../src/theme/sunlightVendorTheme';
import {
  BADGE_VARIANTS, BUTTON_VARIANTS, TONES, badgeColors, buttonColors, toneColors
} from '../../src/theme/componentColors';
import { resolveMode } from '../../src/theme/resolveMode';

const here = path.dirname(fileURLToPath(import.meta.url));
const sourceRoot = path.resolve(here, '../../src');

const themes = [
  { name: 'Dark', palette: Tokens.colors },
  { name: 'Sunlight', palette: sunlightVendorTheme }
];
const SURFACES = ['canvas', 'surface', 'surfaceElevated', 'surfaceHighlight'];
// Surfaces that carry coloured text or controls in practice (the highlight surface only holds primary text).
const COMMON_SURFACES = ['canvas', 'surface', 'surfaceElevated'];

function luminance(hex) {
  const channels = hex.slice(1).match(/.{2}/g).map(channel => parseInt(channel, 16) / 255);
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
function contrast(a, b) {
  assert.match(a, /^#[0-9a-fA-F]{6}$/, `${a} must be a #RRGGBB literal so contrast can be verified`);
  assert.match(b, /^#[0-9a-fA-F]{6}$/, `${b} must be a #RRGGBB literal so contrast can be verified`);
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
function atLeast(label, fg, bg, minimum) {
  const ratio = contrast(fg, bg);
  assert.ok(ratio >= minimum, `${label}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1; require ${minimum}:1`);
}

async function sourceFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(full));
    else if (/\.(?:ts|tsx)$/.test(entry.name)) files.push(full);
  }
  return files;
}
const rel = file => path.relative(sourceRoot, file).split(path.sep).join('/');

test('Badge variants keep AA text contrast in Dark and Sunlight', () => {
  for (const { name, palette } of themes) {
    for (const variant of BADGE_VARIANTS) {
      const tone = badgeColors(palette, variant);
      atLeast(`${name} Badge ${variant}`, tone.text, tone.bg, 4.5);
    }
    for (const tone of TONES) {
      const colors = toneColors(palette, tone);
      atLeast(`${name} Notice/Pill ${tone}`, colors.text, colors.bg, 4.5);
    }
  }
});

test('Button variants keep AA label contrast and a 3:1 outline in Dark and Sunlight', () => {
  for (const { name, palette } of themes) {
    for (const variant of BUTTON_VARIANTS) {
      const colors = buttonColors(palette, variant);
      atLeast(`${name} Button ${variant} label`, colors.text, colors.bg, 4.5);
      if (variant === 'outline' || variant === 'ghost') {
        // Transparent buttons sit directly on whatever surface holds them.
        for (const surface of SURFACES) atLeast(`${name} Button ${variant} label on ${surface}`, colors.text, palette[surface], 4.5);
      }
      if (variant === 'secondary' || variant === 'outline') {
        for (const surface of COMMON_SURFACES) atLeast(`${name} Button ${variant} outline on ${surface}`, colors.edge, palette[surface], 3);
      }
    }
    // The single primary call-to-action fill must read as white-on-crimson at AA.
    atLeast(`${name} primary fill`, palette.onPrimary, palette.primary, 4.5);
    atLeast(`${name} danger fill`, palette.onPrimary, palette.dangerFill, 4.5);
  }
});

test('accent, focus ring, control borders and status text hold up on every surface', () => {
  for (const { name, palette } of themes) {
    for (const surface of SURFACES) {
      atLeast(`${name} accent text on ${surface}`, palette.accent, palette[surface], 4.5);
      atLeast(`${name} focus ring on ${surface}`, palette.focusRing, palette[surface], 3);
      for (const key of ['successText', 'warningText', 'dangerText', 'infoText']) {
        atLeast(`${name} ${key} on ${surface}`, palette[key], palette[surface], 4.5);
      }
    }
    for (const surface of COMMON_SURFACES) {
      atLeast(`${name} input border on ${surface}`, palette.controlBorder, palette[surface], 3);
      for (const key of ['alertRed', 'zesaGreen', 'hotGold', 'zesaAmber']) {
        atLeast(`${name} ${key} text on ${surface}`, palette[key], palette[surface], 4.5);
      }
    }
    // Green is used for amounts on highlighted rows too, so it must hold on all four surfaces.
    for (const surface of SURFACES) {
      atLeast(`${name} zesaGreen text on ${surface}`, palette.zesaGreen, palette[surface], 4.5);
    }
    atLeast(`${name} accent on selected chip fill`, palette.accent, palette.accentSubtle, 4.5);
    atLeast(`${name} inverse text on accent fill (selected checkbox)`, palette.textInverse, palette.accent, 4.5);
  }
});

test('Sunlight overrides every meaning token instead of inheriting the dark value', async () => {
  const sunlightSource = await readFile(path.join(sourceRoot, 'theme/sunlightVendorTheme.ts'), 'utf8');
  const defined = new Set([...sunlightSource.matchAll(/\b([A-Za-z][A-Za-z0-9]*)\s*:\s*['"]/g)].map(match => match[1]));
  // Brand-neutral values that are intentionally identical in both themes (carrier brand colours and the crimson logotype).
  const sharedOnPurpose = new Set(['hotRed', 'navy', 'blue', 'cszBlue', 'econet', 'econetBlue', 'netOne', 'netOneOrange',
    'telecel', 'telecelRed', 'ecoCash']);
  const missing = Object.keys(Tokens.colors).filter(key => !defined.has(key) && !sharedOnPurpose.has(key));
  assert.deepEqual(missing, [], `Sunlight forgot to override: ${missing.join(', ')}`);

  for (const key of ['accent', 'accentSubtle', 'focusRing', 'controlBorder', 'successText', 'successBg', 'warningText',
    'warningBg', 'dangerText', 'dangerBg', 'infoText', 'infoBg', 'canvas', 'surface', 'textPrimary']) {
    assert.notEqual(sunlightVendorTheme[key], Tokens.colors[key], `${key} must differ between Dark and Sunlight`);
  }
});

test('brand crimson is reserved for the logotype and the primary fill', async () => {
  const allowedWordmarkUses = new Map([
    ['components/dashboard/dashboard.styles.ts', 1],
    ['components/landing/LandingFooter.tsx', 1],
    ['components/landing/LandingNavbar.tsx', 1],
    ['screens/LoginScreen.tsx', 2],
    ['navigation/AppTabBar.tsx', 1]
  ]);
  const observedWordmarkUses = new Map();
  const hotRedAsText = /\b(?:color|textColor|tintColor|headerTintColor|tabBarActiveTintColor)\s*[:=]\s*\{?\s*[\w.]*hotRed\b/;
  const primaryAsText = /\b(?:color|textColor|tintColor)\s*[:=]\s*\{?\s*[\w.]*\.primary\b(?!Subtle|Hover)/;
  for (const file of await sourceFiles(sourceRoot)) {
    const name = rel(file);
    if (name.startsWith('theme/')) continue;
    const source = await readFile(file, 'utf8');
    source.split(/\r?\n/).forEach((line, index) => {
      const where = `${name}:${index + 1}`;
      if (hotRedAsText.test(line)) {
        assert.ok(allowedWordmarkUses.has(name), `${where} uses hotRed as a text colour outside the logotype`);
        observedWordmarkUses.set(name, (observedWordmarkUses.get(name) ?? 0) + 1);
      }
      assert.doesNotMatch(line, primaryAsText, `${where} uses the primary fill colour as text; use accent`);
      assert.doesNotMatch(line, /#E51937/i, `${where} hard-codes brand crimson`);
      assert.doesNotMatch(line, /#EF4444/i, `${where} hard-codes the old error red, which fails 4.5:1 on dark surfaces; use dangerText`);
    });
  }
  assert.deepEqual(Object.fromEntries(observedWordmarkUses), Object.fromEntries(allowedWordmarkUses),
    'only the known HOT Recharge wordmarks may use hotRed as text');
});

test('navigation and dashboard cards use neutral theme roles instead of brand-coloured text or borders', async () => {
  const navigator = await readFile(path.join(sourceRoot, 'navigation/AppNavigator.tsx'), 'utf8');
  assert.doesNotMatch(navigator, /\bhotRed\b/, 'navigation headings use readable palette text, not brand crimson');
  assert.match(navigator, /headerTitleStyle:\s*\{[^}]*color:\s*palette\.textPrimary/s);

  const serviceGrid = await readFile(path.join(sourceRoot, 'components/dashboard/ServiceGrid.tsx'), 'utf8');
  assert.match(serviceGrid, /style=\{dashboardStyles\.tile\}/);
  const dashboardStyles = await readFile(path.join(sourceRoot, 'components/dashboard/dashboard.styles.ts'), 'utf8');
  for (const card of ['tile', 'entCard']) {
    const declaration = new RegExp(`${card}:\\s*\\{([^}]*)\\}`).exec(dashboardStyles);
    assert.ok(declaration, `dashboard ${card} style must exist`);
    assert.match(declaration[1], /borderColor:\s*palette\.surfaceBorderStrong/,
      `dashboard ${card} border must use a neutral surface role`);
  }

  // Legacy dashboard cards may be absent after the current UI cleanup. If reintroduced,
  // their borders must stay neutral rather than following each service brand colour.
  for (const legacy of ['components/ExecutiveSpeedBar.tsx', 'components/dashboard/EnterpriseSystemsGrid.tsx']) {
    try {
      const source = await readFile(path.join(sourceRoot, legacy), 'utf8');
      assert.doesNotMatch(source,
        /border(?:Color|TopColor|BottomColor|LeftColor|RightColor)\s*:\s*(?:palette|Colors)\.(?:hotRed|hotGold|zesaAmber|zesaGreen|cszBlue)/,
        `${legacy} must use neutral card borders`);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }
});

test('connectivity and recovery banners take their colours from the active theme palette', async () => {
  const connectivity = await readFile(path.join(sourceRoot, 'components/ConnectivityBanner.tsx'), 'utf8');
  assert.match(connectivity, /useHotTheme\(\)/);
  assert.match(connectivity, /toneColors\(colors,/);
  assert.match(connectivity, /backgroundColor:\s*copy\.tone\.bg/);
  assert.match(connectivity, /borderColor:\s*copy\.tone\.border/);
  assert.doesNotMatch(connectivity, /#[0-9a-f]{3,8}\b|rgba?\(/i);

  const boundary = await readFile(path.join(sourceRoot, 'components/ErrorBoundary.tsx'), 'utf8');
  assert.match(boundary, /useHotTheme\(\)/);
  assert.match(boundary, /toneColors\(colors,\s*'danger'\)/);
  assert.match(boundary, /backgroundColor:\s*colors\.background/);
  assert.match(boundary, /backgroundColor:\s*colors\.surface/);
  assert.doesNotMatch(boundary, /#[0-9a-f]{3,8}\b|rgba?\(/i);
});

test('no font size below 14 and the type scale starts at 16 for body text', async () => {
  assert.equal(Tokens.typography.body.fontSize, 16);
  for (const [name, style] of Object.entries(Tokens.typography)) {
    assert.ok(style.fontSize >= 14, `typography.${name} is ${style.fontSize}; minimum is 14`);
  }
  for (const file of await sourceFiles(sourceRoot)) {
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(/fontSize:\s*(\d+(?:\.\d+)?)/g)) {
      assert.ok(Number(match[1]) >= 14, `${rel(file)} has fontSize ${match[1]}; minimum is 14`);
    }
  }
});

test('Match Device follows the device and explicit choices always win', () => {
  assert.equal(resolveMode('system', 'light'), 'sunlight');
  assert.equal(resolveMode('system', 'dark'), 'dark');
  assert.equal(resolveMode('system', null), 'dark');
  assert.equal(resolveMode('dark', 'light'), 'dark');
  assert.equal(resolveMode('sunlight', 'dark'), 'sunlight');
});

test('password toggle reports its pressed state and keeps its required label', async () => {
  const input = await readFile(path.join(sourceRoot, 'components/ui/Input.tsx'), 'utf8');
  assert.match(input, /'aria-pressed':\s*!secure/);
  assert.match(input, /accessibilityLabel=\{secure \? 'Show password' : 'Hide password'\}/);
});
