import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const editorSource = readFileSync(new URL('../src/components/Editor.tsx', import.meta.url), 'utf8');
const pluginSource = readFileSync(new URL('../src/editor/selectionHighlight.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

test('selection highlights only selected text per line instead of full-width rows', () => {
  assert.match(editorSource, /import \{ editorSelectionHighlight \} from '\.\.\/editor\/selectionHighlight';/);
  assert.match(editorSource, /editorSelectionHighlight\(\),/);
  assert.match(editorSource, /drawSelection\(\),/);
  assert.match(pluginSource, /Decoration\.mark\(\{ class: 'cm-selected-text' \}\)/);
  assert.match(pluginSource, /const line = doc\.lineAt\(pos\);/);
  assert.match(pluginSource, /const segmentEnd = Math\.min\(line\.to, end\);/);
  assert.match(pluginSource, /builder\.add\(pos, segmentEnd, selectedMark\)/);
  assert.match(pluginSource, /update\.selectionSet \|\| update\.docChanged \|\| update\.viewportChanged/);
  assert.match(css, /\.cm-editor \.cm-selectionLayer \{\s*display: none;\s*\}/);
  assert.match(css, /\.cm-editor \.cm-selected-text \{[\s\S]*?background-color: var\(--selection-bg\);[\s\S]*?padding: 1px 2px;[\s\S]*?margin: -1px -2px;[\s\S]*?box-decoration-break: clone;[\s\S]*?\}/);
});
