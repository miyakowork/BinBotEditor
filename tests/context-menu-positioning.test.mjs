import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const readComponent = (name) => readFileSync(new URL(`../src/components/${name}.tsx`, import.meta.url), 'utf8');
const menu = readComponent('ContextMenu');
const panel = readComponent('ui/dropdown-menu');
const tooltip = readComponent('ui/Tooltip');

test('context menu anchors its portalled popup to the original viewport pointer coordinates', () => {
  assert.match(menu, /getBoundingClientRect: \(\) => new DOMRect\(x, y, 0, 0\)/);
  assert.match(menu, /<ContextMenuContent[\s\S]*?anchor=\{anchor\}/);
  assert.match(panel, /from '@base-ui\/react\/context-menu'/);
  assert.match(panel, /<ContextMenu\.Portal>[\s\S]*?<ContextMenu\.Positioner\s+anchor=\{anchor\}/);
  assert.match(panel, /<ContextMenu\.Backdrop[\s\S]*?onPointerDownCapture=[\s\S]*?onOutsidePress\(\)/);
  assert.match(panel, /collisionPadding=\{8\}/);
  assert.match(panel, /max-h-\[var\(--available-height\)\] overflow-y-auto/);
});

test('tooltips preserve trigger refs and use the requested side, delay and viewport padding', () => {
  assert.match(tooltip, /<TooltipPrimitive\.Trigger render=\{children\} delay=\{delay\}/);
  assert.match(tooltip, /<TooltipPrimitive\.Portal>\s*<TooltipPrimitive\.Positioner\s+positionMethod="fixed"\s+side=\{side\}/);
  assert.match(tooltip, /collisionPadding=\{8\}/);
  assert.match(tooltip, /disabled=\{children\.props\.disabled\}/);
});
