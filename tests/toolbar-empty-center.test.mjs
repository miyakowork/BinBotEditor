import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const toolbarSource = readFileSync(
  new URL('../src/components/Toolbar.tsx', import.meta.url),
  'utf8',
);

test('toolbar keeps an empty draggable center region', () => {
  assert.doesNotMatch(toolbarSource, /const folderName\s*=/);
  assert.doesNotMatch(toolbarSource, /useEditorStore\(\(s\) => s\.folderPath\)/);
  assert.match(
    toolbarSource,
    /<div data-tauri-drag-region className="flex-1 h-full flex items-center justify-center"\s*\/>/,
  );
});

test('the main toolbar contains only file and editor controls', () => {
  const labels = Array.from(toolbarSource.matchAll(/aria-label="([^"]+)"/g), (match) => match[1]);
  assert.deepEqual(labels, ['切换侧边栏', '打开文件夹', '新建文件', '在文件中查找', '切换主题', '设置']);
  assert.doesNotMatch(toolbarSource, /role="tablist"/);
});
