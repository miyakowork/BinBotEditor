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
    app.indexOf("setBootStatus('就绪')") < app.indexOf('await restoreRemainingSession('),
    'remaining tabs must restore only after the startup-ready status',
  );
});

test('the in-window boot screen reports the real critical startup stages', () => {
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

test('fast startup reveals the interface immediately without an artificial minimum duration', () => {
  const app = readFileSync(resolve(repoRoot, 'src/App.tsx'), 'utf8');
  const readyIndex = app.indexOf("setBootStatus('就绪')");
  const revealIndex = app.indexOf("await emit('app-ready', {})");
  const mountIndex = app.indexOf('setBootReady(true)');

  assert.doesNotMatch(app, /waitForMinimumBootDuration/);
  assert.doesNotMatch(app, /minimumMs/);
  assert.ok(readyIndex >= 0 && readyIndex < revealIndex, 'ready must be shown before the reveal signal');
  assert.ok(revealIndex < mountIndex, 'real UI mounts immediately after the reveal signal');
});

test('boot status and progress render inside the main window instead of a separate splash window', () => {
  const app = readFileSync(resolve(repoRoot, 'src/App.tsx'), 'utf8');
  const bootScreen = readFileSync(resolve(repoRoot, 'src/components/BootScreen.tsx'), 'utf8');
  const bootStore = readFileSync(resolve(repoRoot, 'src/utils/boot.ts'), 'utf8');
  const indexHtml = readFileSync(resolve(repoRoot, 'index.html'), 'utf8');

  assert.match(app, /import BootScreen from '\.\/components\/BootScreen'/);
  assert.match(app, /if \(!bootReady\) \{\s*return <BootScreen \/>;/);
  assert.match(app, /<BootScreen leaving \/>/);
  assert.match(bootScreen, /className=\{`boot-screen\$\{leaving \? ' boot-screen-leaving' : ''\}`\}/);
  assert.match(bootScreen, /subscribeBootState/);
  assert.match(bootScreen, /boot-status/);
  assert.match(bootScreen, /boot-progress/);
  assert.match(bootStore, /export function setBootStatus/);
  assert.match(indexHtml, /<div id="boot"/);
  assert.match(indexHtml, /emit\('boot-painted'/);
});

test('session restore exposes critical and background phases', () => {
  const source = readFileSync(resolve(repoRoot, 'src/utils/sessionRestore.ts'), 'utf8');

  assert.match(source, /export async function restoreCriticalSession/);
  assert.match(source, /export async function restoreRemainingSession/);
  assert.match(source, /activeTabIndex/);
  assert.match(source, /insertRestoredTab/);
});
