import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const toolbarSource = readFileSync(
  new URL('../src/components/Toolbar.tsx', import.meta.url),
  'utf8',
);

test('toolbar shows only the current path without app icon or product name', () => {
  assert.match(toolbarSource, /useEditorStore\(\(s\) => s\.folderPath\)/);
  assert.match(toolbarSource, /let pathText = activeTab\?\.name \?\? '';/);
  assert.match(toolbarSource, /relative\.split\(\/\[\\\\\/\]\/\)\.join\(' \/ '\)/);
  assert.doesNotMatch(toolbarSource, /BinBot Editor/);
  assert.doesNotMatch(toolbarSource, /appIcon|icon-source\.svg/);
  assert.match(toolbarSource, /\{pathText && \(/);
  assert.match(toolbarSource, /<div data-tauri-drag-region className="flex-1 h-full min-w-2" \/>/);
  assert.doesNotMatch(toolbarSource, /folderName/);
});

test('the main toolbar exposes search, sidebar, theme toggle, and settings controls', () => {
  const labels = Array.from(toolbarSource.matchAll(/aria-label="([^"]+)"/g), (match) => match[1]);
  assert.deepEqual(labels, ['在文件中查找', '切换侧边栏', '设置']);
  assert.match(toolbarSource, /aria-label=\{theme === 'dark' \? '切换亮色模式' : '切换暗色模式'\}/);
  assert.doesNotMatch(toolbarSource, /切换主题/);
  assert.doesNotMatch(toolbarSource, /role="tablist"/);
  assert.match(toolbarSource, /<kbd[^>]*>\{formatAccel\('CmdOrCtrl\+K'\)\}<\/kbd>/);
});
