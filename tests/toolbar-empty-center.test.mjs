import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const toolbarSource = readFileSync(
  new URL('../src/components/Toolbar.tsx', import.meta.url),
  'utf8',
);

test('toolbar merges the current path into the brand area and keeps a flexible drag region', () => {
  assert.match(toolbarSource, /useEditorStore\(\(s\) => s\.folderPath\)/);
  assert.match(toolbarSource, /let pathText = activeTab\?\.name \?\? '';/);
  assert.match(toolbarSource, /relative\.split\(\/\[\\\\\/\]\/\)\.join\(' \/ '\)/);
  assert.match(toolbarSource, /<span className="text-\[13px\] font-semibold tracking-\[-0\.1px\] whitespace-nowrap">BinBot Editor<\/span>/);
  assert.match(toolbarSource, /<div data-tauri-drag-region className="flex-1 h-full min-w-2" \/>/);
  assert.doesNotMatch(toolbarSource, /folderName/);
});

test('the main toolbar exposes only search, sidebar, and settings controls', () => {
  const labels = Array.from(toolbarSource.matchAll(/aria-label="([^"]+)"/g), (match) => match[1]);
  assert.deepEqual(labels, ['在文件中查找', '切换侧边栏', '设置']);
  assert.doesNotMatch(toolbarSource, /切换主题/);
  assert.doesNotMatch(toolbarSource, /role="tablist"/);
  assert.match(toolbarSource, /<kbd[^>]*>\{formatAccel\('CmdOrCtrl\+K'\)\}<\/kbd>/);
});
