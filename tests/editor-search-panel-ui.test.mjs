import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const panelSource = readFileSync(new URL('../src/editor/searchPanel.tsx', import.meta.url), 'utf8');
const editorSource = readFileSync(new URL('../src/components/Editor.tsx', import.meta.url), 'utf8');
const stylesSource = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

test('editor replaces the default CodeMirror search panel with the branded top panel', () => {
  assert.match(editorSource, /createBinBotSearchPanel/);
  assert.match(editorSource, /search\(\{\s*top: true,\s*createPanel: createBinBotSearchPanel,?\s*\}\)/);
});

test('search panel exposes the selected compact controls and collapsed replace section', () => {
  assert.match(panelSource, /placeholder="在当前文件中查找"/);
  assert.match(panelSource, /区分大小写/);
  assert.match(panelSource, /全词匹配/);
  assert.match(panelSource, /正则/);
  assert.match(panelSource, /替换/);
  assert.match(panelSource, /setReplaceExpanded/);
  assert.match(panelSource, /aria-expanded=\{replaceExpanded\}/);
});

test('search panel keeps native search commands and accessible labels', () => {
  assert.match(panelSource, /findPrevious\(view\)/);
  assert.match(panelSource, /findNext\(view\)/);
  assert.match(panelSource, /replaceNext\(view\)/);
  assert.match(panelSource, /replaceAll\(view\)/);
  assert.match(panelSource, /closeSearchPanel\(view\)/);
  assert.match(panelSource, /aria-label="上一个匹配"/);
  assert.match(panelSource, /aria-label="下一个匹配"/);
});

test('floating panel anchors right and focuses its query after React mounts', () => {
  assert.match(stylesSource, /\.cm-editor > \.cm-panels-top:has\(\.binbot-search-panel-host\)[\s\S]*?right: 12px;[\s\S]*?left: auto;/);
  assert.match(panelSource, /const searchInputRef = useRef<HTMLInputElement>\(null\)/);
  assert.match(panelSource, /useEffect\(\(\) => \{[\s\S]*?searchInputRef\.current\?\.focus\(\)[\s\S]*?searchInputRef\.current\?\.select\(\)/);
  assert.match(panelSource, /ref=\{searchInputRef\}/);
});

test('search panel matches the selected width and focus-blue match treatment', () => {
  assert.match(stylesSource, /width: min\(432px, calc\(100% - 24px\)\)/);
  assert.match(stylesSource, /@container \(max-width: 400px\)/);
  assert.doesNotMatch(panelSource, /100vw/);
  assert.match(stylesSource, /\.cm-searchMatch \{[\s\S]*?rgb\(var\(--ring\) \/ 0\.22\)/);
  assert.match(stylesSource, /\.cm-searchMatch-selected \{[\s\S]*?rgb\(var\(--ring\)\)/);
});

test('CodeMirror panel destruction defers React root cleanup outside the current event', () => {
  assert.match(panelSource, /destroy\(\) \{[\s\S]*?queueMicrotask\(\(\) => this\.root\.unmount\(\)\)/);
});

test('live search restores the typed selection after CodeMirror selects the whole field', () => {
  assert.match(panelSource, /input\?\.selectionStart[\s\S]*?input\?\.selectionEnd[\s\S]*?findNext\(view\);[\s\S]*?input\.setSelectionRange\(start, end\)/);
  assert.match(panelSource, /onCompositionEnd=\{\(event\) => updateQuery/);
  assert.match(panelSource, /event\.nativeEvent\.isComposing \|\| event\.nativeEvent\.keyCode === 229/);
});
