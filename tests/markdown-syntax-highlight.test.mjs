import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const editorSource = readFileSync(
  new URL('../src/components/Editor.tsx', import.meta.url),
  'utf8',
);

test('Markdown source tokens map to distinct A′ syntax colors', () => {
  const style = editorSource.slice(
    editorSource.indexOf('const brandHighlightStyle = HighlightStyle.define(['),
    editorSource.indexOf('// 始终启用的基础扩展'),
  );
  assert.match(style, /tags\.heading1[\s\S]*?color: 'rgb\(var\(--syn-typ\)\)'[\s\S]*?fontWeight: '600'/);
  assert.match(style, /tag: \[tags\.strong\], fontWeight: '600', color: 'rgb\(var\(--syn-num\)\)'/);
  assert.match(style, /tag: \[tags\.emphasis\], fontStyle: 'italic', color: 'rgb\(var\(--syn-fn\)\)'/);
  assert.match(style, /tag: \[tags\.strikethrough\], textDecoration: 'line-through', color: 'rgb\(var\(--muted-foreground\)\)'/);
  assert.match(style, /tag: \[tags\.link, tags\.url\], color: 'rgb\(var\(--syn-typ\)\)'/);
  assert.match(style, /tag: \[tags\.monospace\], color: 'rgb\(var\(--syn-str\)\)'/);
  assert.match(style, /tag: \[tags\.quote\], color: 'rgb\(var\(--muted-foreground\)\)'/);
  assert.doesNotMatch(style, /tag: \[tags\.list\]/, 'list text must stay foreground instead of turning dim');
  assert.match(style, /tags\.atom[\s\S]*?syn-num/, 'task markers stay distinguishable');
});
