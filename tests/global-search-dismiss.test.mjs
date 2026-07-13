import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/components/GlobalSearch.tsx', import.meta.url), 'utf8');

test('the dedicated global-search backdrop closes on pointer down before input blur consumes the click', () => {
  const backdrop = source.match(/\{\/\* 遮罩 \*\/\}[\s\S]*?<FocusSafeBackdrop[\s\S]*?\/>/)?.[0] ?? '';
  assert.match(backdrop, /onDismiss=\{closeGlobalSearch\}/);
  assert.match(source, /import FocusSafeBackdrop from '\.\/ui\/FocusSafeBackdrop';/);
});

test('Escape closes global search through the same action', () => {
  assert.match(source, /useTemporaryFocus\(\{[\s\S]*?onEscape: closeGlobalSearch[\s\S]*?\}\)/);
  assert.doesNotMatch(source, /onKeyDown=\{\(e\) => \{ if \(e\.key === 'Escape'\)/);
});

test('the dialog body is separate from the backdrop dismissal handler', () => {
  const dialogBody = source.match(/\{\/\* 弹窗主体 \*\/\}[\s\S]*?<div[\s\S]*?>/)?.[0] ?? '';
  assert.doesNotMatch(dialogBody, /onClick=\{closeGlobalSearch\}/);
});
