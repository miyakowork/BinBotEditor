import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('startup loads only the active language before revealing the main window', () => {
  const app = readFileSync(resolve(repoRoot, 'src/App.tsx'), 'utf8');

  assert.doesNotMatch(app, /preloadAllLanguages/);
  assert.match(app, /await loadLanguage\(activeLanguage\)/);
  assert.ok(
    app.indexOf("setSplashStatus('就绪')") < app.indexOf('await restoreRemainingSession('),
    'remaining tabs must restore only after the startup-ready status',
  );
});

test('splash reports the real critical startup stages', () => {
  const app = readFileSync(resolve(repoRoot, 'src/App.tsx'), 'utf8');

  for (const status of [
    '正在初始化应用…',
    '正在恢复活动文件…',
    '正在打开工作目录…',
    '就绪',
  ]) {
    assert.match(app, new RegExp(status));
  }
  assert.match(app, /正在加载.+语法…/);
});

test('fast startup keeps the splash visible for at least 1.5 seconds', () => {
  const app = readFileSync(resolve(repoRoot, 'src/App.tsx'), 'utf8');
  const waitIndex = app.indexOf('await waitForMinimumSplashDuration(startupStartedAt, 1500)');
  const readyIndex = app.indexOf("setSplashStatus('就绪')");
  const revealIndex = app.indexOf("await emit('app-ready', {})");

  assert.match(app, /const startupStartedAt = performance\.now\(\)/);
  assert.ok(waitIndex >= 0, 'startup must enforce the approved 1500ms minimum');
  assert.ok(readyIndex < waitIndex, 'ready must be shown while the animation finishes');
  assert.ok(waitIndex < revealIndex, 'minimum-duration wait must finish before reveal');
});

test('session restore exposes critical and background phases', () => {
  const source = readFileSync(resolve(repoRoot, 'src/utils/sessionRestore.ts'), 'utf8');

  assert.match(source, /export async function restoreCriticalSession/);
  assert.match(source, /export async function restoreRemainingSession/);
  assert.match(source, /activeTabIndex/);
  assert.match(source, /insertRestoredTab/);
});
