import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { selectionFrames } from '../src/hooks/useSelectionLine.ts';

const read = (path: string) => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
const edges = (from: { left: number; width: number }, to: { left: number; width: number }) =>
  selectionFrames(from, to).map(({ transform }) => {
    const [x, scale] = String(transform).match(/-?\d+(\.\d+)?/g)!.map(Number);
    const left = to.left + x;
    return [left, left + scale * to.width];
  });

test('active marker moves between unequal widths, leading edge first, without overshooting either control', () => {
  const narrow = { left: 16, width: 36 };
  const wide = { left: 68, width: 44 };
  for (const [from, to] of [[narrow, wide], [wide, narrow]]) {
    const [start, middle, end] = edges(from, to);
    assert.deepEqual(start, [from.left, from.left + from.width]);
    assert.deepEqual(end, [to.left, to.left + to.width]);
    assert.ok(middle[1] - middle[0] > 40);
    assert.ok(middle[0] > 16 && middle[1] < 112);
  }
});

test('rapid retargeting starts at the current visual bounds; hidden/unmoved targets skip animation', () => {
  const a = { left: -50, width: 150 };
  const b = { left: 100, width: 100 };
  const [, [left, right]] = edges(a, b);
  assert.deepEqual(edges({ left, width: right - left }, a)[0], [left, right]);
  assert.deepEqual(selectionFrames(a, a), []);
  assert.deepEqual(selectionFrames(a, { ...b, width: 0 }), []);
  assert.deepEqual(selectionFrames({ ...a, width: 0 }, b), []);
});

test('all three selectors share motion, avoiding tab drag and reduced motion', () => {
  assert.match(read('components/TabBar.tsx'), /useSelectionLine\(dragVisual \? null : activeTabId\)/);
  assert.match(read('components/NewTabPage.tsx'), /useSelectionLine\(selected\)/);
  assert.match(read('components/MarkdownSidebarModeToggle.tsx'), /useSelectionLine\(mode\)/);
  const hook = read('hooks/useSelectionLine.ts');
  assert.match(hook, /getBoundingClientRect\(\)[\s\S]*?flight.current\?\.cancel\(\)[\s\S]*?prefers-reduced-motion: reduce[\s\S]*?to\.animate/);
});

test('reveal hides controls immediately, cancels pending teardown and returns focus when closing replace', () => {
  const reveal = read('components/ui/Reveal.tsx');
  assert.match(reveal, /region.current.inert = !open/);
  assert.match(reveal, /prefers-reduced-motion: reduce/);
  assert.match(reveal, /return \(\) => window.clearTimeout\(timer\)/);
  assert.match(read('components/NewTabPage.tsx'), /<Reveal open=\{selected === 2\}>/);
  assert.match(read('editor/searchPanel.tsx'), /if \(replaceRowRef.current\?\.contains\(document.activeElement\)\) searchInputRef.current\?\.focus\(\)[\s\S]*?<Reveal open=\{replaceExpanded\}>/);
});
