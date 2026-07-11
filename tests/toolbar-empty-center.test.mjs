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
