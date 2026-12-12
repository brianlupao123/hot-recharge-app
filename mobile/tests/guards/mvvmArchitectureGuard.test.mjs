import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const guardDirectory = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(guardDirectory, '../..');
const sourceRoot = path.join(mobileRoot, 'src');

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(fullPath));
    else if (/\.(?:ts|tsx|js|jsx)$/.test(entry.name)) files.push(fullPath);
  }
  return files;
}

test('screens keep HTTP and persistence access behind ViewModels', async () => {
  const screens = (await sourceFiles(path.join(sourceRoot, 'screens')))
    .filter(file => /\.tsx$/.test(file));
  assert.ok(screens.length >= 11, `expected the 11 existing screens, found ${screens.length}`);

  const forbidden = /(?:\baxios\b|\bfetch\s*\(|\bAsyncStorage\b|\blocalStorage\b|\bApiService\b|(?:core\/(?:http|storage)|data\/repositories|services\/(?:api|auth)))/;
  for (const file of screens) {
    const source = await readFile(file, 'utf8');
    assert.doesNotMatch(source, forbidden, `${path.relative(mobileRoot, file)} must not access HTTP or persistence directly`);
  }
});

test('domain screens use a ViewModel and Landing remains a presentation-only shell', async () => {
  const screens = (await sourceFiles(path.join(sourceRoot, 'screens')))
    .filter(file => /\.tsx$/.test(file));
  for (const file of screens) {
    const source = await readFile(file, 'utf8');
    if (path.basename(file) === 'LandingScreen.tsx') {
      assert.match(source, /Landing(?:Navbar|Hero|ServiceGrid|Stepper|Footer)/,
        'LandingScreen should only compose the landing presentation components');
      continue;
    }
    assert.match(
      source,
      /from\s+['"][^'"]*viewmodels\/use[A-Za-z]+ViewModel['"]/,
      `${path.relative(mobileRoot, file)} must bind business behavior through a ViewModel`
    );
  }
});

test('ViewModels and domain modules do not depend on screens or presentation components', async () => {
  const viewModels = await sourceFiles(path.join(sourceRoot, 'viewmodels'));
  const domainFiles = await sourceFiles(path.join(sourceRoot, 'domain'));
  assert.ok(viewModels.length > 0);
  assert.ok(domainFiles.length > 0);

  const presentationImport = /from\s+['"][^'"]*(?:\/screens\/|\/components\/)/;
  for (const file of [...viewModels, ...domainFiles]) {
    const source = await readFile(file, 'utf8');
    assert.doesNotMatch(source, presentationImport, `${path.relative(mobileRoot, file)} must not import presentation code`);
  }

  const domainBoundary = /from\s+['"](?:axios|react-native|@react-native-async-storage\/async-storage|\.\.\/.*(?:core\/http|core\/storage|data\/datasources))/;
  for (const file of domainFiles) {
    const source = await readFile(file, 'utf8');
    assert.doesNotMatch(source, domainBoundary, `${path.relative(mobileRoot, file)} must remain framework and persistence independent`);
  }
});

test('deprecated store is absent and API/auth compatibility shims stay small', async () => {
  await assert.rejects(stat(path.join(sourceRoot, 'store')), { code: 'ENOENT' });
  for (const shim of ['api.ts', 'auth.ts']) {
    const file = path.join(sourceRoot, 'services', shim);
    const source = await readFile(file, 'utf8');
    const lines = source.split(/\r?\n/).length;
    assert.ok(lines < 250, `${shim} grew to ${lines} lines; move implementation into core/domain/data`);
  }
});

test('MVVM screen inventory remains mapped to its ViewModels', async () => {
  const screens = (await sourceFiles(path.join(sourceRoot, 'screens')))
    .filter(file => /\.tsx$/.test(file) && path.basename(file) !== 'LandingScreen.tsx');
  const viewModelNames = new Set((await readdir(path.join(sourceRoot, 'viewmodels')))
    .filter(name => /^use.+ViewModel\.ts$/.test(name)));
  for (const file of screens) {
    const source = await readFile(file, 'utf8');
    const match = source.match(/from\s+['"][^'"]*viewmodels\/(use[A-Za-z]+ViewModel)(?:\.ts)?['"]/);
    assert.ok(match, `${path.relative(mobileRoot, file)} must import a ViewModel`);
    assert.ok(viewModelNames.has(`${match[1]}.ts`), `${match[1]} must exist under src/viewmodels`);
  }
});
