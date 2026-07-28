import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const editorSource = readFileSync(
  new URL('../src/components/Editor.tsx', import.meta.url),
  'utf8',
);

test('CodeMirror uses one explicit set of font metrics for content and gutters', () => {
  assert.match(editorSource, /const fontRendering = \{/);
  assert.match(editorSource, /fontVariantLigatures: 'none'/);
  assert.match(editorSource, /fontFeatureSettings: '"liga" 0, "calt" 0'/);
  assert.match(editorSource, /fontKerning: 'none'/);
  assert.match(editorSource, /fontSynthesis: 'none'/);
  assert.match(editorSource, /'\.cm-content': \{ paddingLeft: '4px', \.\.\.fontRendering \}/);
  assert.match(editorSource, /'\.cm-gutters': \{ \.\.\.fontRendering \}/);
});

test('the editor remeasures after a custom font finishes loading', () => {
  const fontLoads = editorSource.match(/document\.fonts\s*\.load\(/g) ?? [];
  assert.equal(fontLoads.length, 2);
  assert.match(editorSource, /if \(viewRef\.current === view\) view\.requestMeasure\(\);/);
});

test('the editor text surface is not composited through an opacity transition', () => {
  const hostIndex = editorSource.indexOf('ref={hostRef}');
  const host = editorSource.slice(hostIndex, hostIndex + 400);

  assert.ok(hostIndex >= 0);
  assert.doesNotMatch(host, /transition-opacity|opacity-0|opacity-100/);
});
