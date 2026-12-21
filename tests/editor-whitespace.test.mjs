import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const editorSource = readFileSync(new URL('../src/components/Editor.tsx', import.meta.url), 'utf8');
const pluginSource = readFileSync(new URL('../src/editor/whitespace.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

test('editor renders whitespace dots and indent guides through a CodeMirror plugin', () => {
  assert.match(editorSource, /import \{ editorWhitespace \} from '\.\.\/editor\/whitespace';/);
  assert.match(editorSource, /editorWhitespace\(\),/);
  assert.match(pluginSource, /Decoration\.mark\(\{ class: 'cm-ws-space' \}\)/);
  assert.match(pluginSource, /'data-indent-guides': ''/);
  assert.match(pluginSource, /--cm-guide-width:\$\{units \* tabSize\};--cm-guide-unit:\$\{tabSize\}/);
  assert.match(pluginSource, /update\.docChanged[\s\S]*?update\.viewportChanged[\s\S]*?update\.geometryChanged/);
  assert.match(css, /\.cm-ws-space \{\s*background-image: none;\s*\}/);
  assert.match(css, /\.cm-editor:hover \.cm-ws-space \{[\s\S]*?radial-gradient\(circle, rgb\(var\(--dim\) \/ 0\.6\)/);
  assert.match(css, /\.cm-editor:hover \.cm-line\[data-indent-guides\] \{[\s\S]*?repeating-linear-gradient\([\s\S]*?rgb\(var\(--dim\) \/ 0\.3\)[\s\S]*?background-size: calc\(var\(--cm-guide-width\) \* 1ch\) 100%;/);
  assert.match(css, /\.cm-editor \.cm-gutters \{[^}]*opacity: 0;[^}]*transition: opacity var\(--motion-base\)/);
  assert.match(css, /\.cm-editor:hover \.cm-gutters \{\s*opacity: 1;\s*\}/);
});
