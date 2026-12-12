import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const guardDirectory = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(guardDirectory, '../..');
const sourceRoot = path.join(mobileRoot, 'src');

async function source(relativePath) {
  return readFile(path.join(sourceRoot, relativePath), 'utf8');
}

function colorMap(text) {
  return Object.fromEntries([...text.matchAll(/\b([A-Za-z][A-Za-z0-9_]*)\s*:\s*['"](#[0-9a-fA-F]{6})['"]/g)]
    .map(([, key, value]) => [key, value]));
}

function luminance(hex) {
  const channels = hex.slice(1).match(/.{2}/g).map(channel => parseInt(channel, 16) / 255);
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(foreground, background) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

test('Dark and Sunlight text meet WCAG AA and headline contrast targets', async () => {
  const base = colorMap(await source('theme/tokens.ts'));
  const sunlight = { ...base, ...colorMap(await source('theme/sunlightVendorTheme.ts')) };
  const palettes = [
    { name: 'Dark', colors: base, headlineMinimum: 10 },
    { name: 'Sunlight', colors: sunlight, headlineMinimum: 7 }
  ];

  for (const palette of palettes) {
    for (const key of ['textPrimary', 'textSecondary', 'textMuted', 'canvas', 'surface', 'surfaceElevated']) {
      assert.match(palette.colors[key] ?? '', /^#[0-9a-fA-F]{6}$/, `${palette.name} is missing ${key}`);
    }
    for (const textKey of ['textPrimary', 'textSecondary', 'textMuted']) {
      for (const surfaceKey of ['canvas', 'surface', 'surfaceElevated']) {
        const ratio = contrast(palette.colors[textKey], palette.colors[surfaceKey]);
        assert.ok(ratio >= 4.5, `${palette.name} ${textKey} on ${surfaceKey} is ${ratio.toFixed(2)}:1; require at least 4.5:1`);
      }
    }
    const headlineRatio = contrast(palette.colors.textPrimary, palette.colors.canvas);
    assert.ok(headlineRatio >= palette.headlineMinimum,
      `${palette.name} primary contrast is ${headlineRatio.toFixed(2)}:1; require ${palette.headlineMinimum}:1`);
  }
});

test('safe-area and keyboard avoidance stay wired through navigation and entry forms', async () => {
  const navigator = await readFile(path.join(sourceRoot, 'navigation/AppNavigator.tsx'), 'utf8');
  const landingNavbar = await readFile(path.join(sourceRoot, 'components/landing/LandingNavbar.tsx'), 'utf8');
  const login = await source('screens/LoginScreen.tsx');
  const safeScroll = await source('components/ui/KeyboardSafeScroll.tsx');

  assert.match(navigator, /useSafeAreaInsets/);
  assert.match(landingNavbar, /useSafeAreaInsets/);
  assert.match(login, /<KeyboardSafeScroll[\s>]/);
  assert.match(safeScroll, /useSafeAreaInsets/);
  assert.match(safeScroll, /KeyboardAvoidingView/);
  assert.match(safeScroll, /keyboard(?:Did|Will)(?:Show|Hide)/);
  assert.match(safeScroll, /keyboardShouldPersistTaps="handled"/);
});

test('shared buttons expose an accessible role and at least 48 dp targets', async () => {
  const button = await source('components/ui/Button.tsx');
  assert.match(button, /accessibilityRole="button"/);
  assert.match(button, /accessibilityState=/);
  assert.match(button, /accessibilityLabel=\{accessibilityLabel\s*\?\?/,
    'text buttons should derive an accessible label when one is not supplied');
  const targets = [...button.matchAll(/minHeight:\s*(\d+)/g)].map(([, height]) => Number(height));
  assert.ok(targets.length >= 3, 'all button sizes must declare ergonomic touch targets');
  assert.ok(targets.every(height => height >= 48), `button target heights were ${targets.join(', ')}`);
});

test('shared inputs expose labels, readable text, inline errors, and ergonomic password controls', async () => {
  const input = await source('components/ui/Input.tsx');
  assert.match(input, /accessibilityLabel=\{props\.accessibilityLabel\s*\?\?\s*label\}/);
  assert.match(input, /required\s*\?\s*' \(required\)'/);
  assert.match(input, /accessibilityRole="alert"/);
  assert.match(input, /fontSize:\s*16/);
  assert.match(input, /minHeight:\s*48/);
  assert.match(input, /accessibilityLabel=\{secure\s*\?\s*'Show password'\s*:\s*'Hide password'\}/);
  assert.match(input, /minWidth:\s*48/);
  assert.match(input, /hitSlop=\{8\}/);
});
