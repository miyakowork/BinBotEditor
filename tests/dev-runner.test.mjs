import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const launcherPath = resolve(repoRoot, 'scripts/dev.mjs');

test('npm dev uses the portable launcher', () => {
  const packageJson = JSON.parse(readFileSync(resolve(repoRoot, 'package.json'), 'utf8'));

  assert.equal(packageJson.scripts.dev, 'node scripts/dev.mjs');
  assert.equal(existsSync(launcherPath), true);
});

test('the launcher only enables the macOS bundle runner on Darwin', async () => {
  assert.equal(existsSync(launcherPath), true);

  const { buildTauriDevArgs } = await import(pathToFileURL(launcherPath));
  assert.deepEqual(buildTauriDevArgs('win32', ['--release']), ['dev', '--release']);
  assert.deepEqual(buildTauriDevArgs('linux', []), ['dev']);

  const darwinArgs = buildTauriDevArgs('darwin', ['--release']);
  assert.equal(darwinArgs[0], 'dev');
  assert.equal(darwinArgs[1], '--runner');
  assert.equal(darwinArgs[2], resolve(repoRoot, 'scripts/tauri-dev-cargo.sh'));
  assert.equal(darwinArgs[3], '--release');
});
