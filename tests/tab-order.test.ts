import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getTabDropPlacement,
  hasExceededTabDragThreshold,
  reorderTabItems,
} from '../src/utils/tabOrder.ts';

interface TestTab {
  id: string;
  label: string;
}

const tabs: TestTab[] = [
  { id: 'a', label: 'Alpha' },
  { id: 'b', label: 'Beta' },
  { id: 'c', label: 'Gamma' },
  { id: 'd', label: 'Delta' },
];

const ids = (items: TestTab[]) => items.map((item) => item.id);

test('moves a later tab before an earlier target', () => {
  const reordered = reorderTabItems(tabs, 'd', 'b', 'before');

  assert.deepEqual(ids(reordered), ['a', 'd', 'b', 'c']);
});

test('moves an earlier tab after a later target', () => {
  const reordered = reorderTabItems(tabs, 'a', 'c', 'after');

  assert.deepEqual(ids(reordered), ['b', 'c', 'a', 'd']);
});

test('calculates forward before placement after removing the dragged tab', () => {
  const reordered = reorderTabItems(tabs, 'a', 'c', 'before');

  assert.deepEqual(ids(reordered), ['b', 'a', 'c', 'd']);
});

test('returns the original array for self, unknown, and equivalent moves', () => {
  assert.equal(reorderTabItems(tabs, 'b', 'b', 'before'), tabs);
  assert.equal(reorderTabItems(tabs, 'missing', 'b', 'before'), tabs);
  assert.equal(reorderTabItems(tabs, 'b', 'missing', 'before'), tabs);
  assert.equal(reorderTabItems(tabs, 'b', 'a', 'after'), tabs);
  assert.equal(reorderTabItems(tabs, 'b', 'c', 'before'), tabs);
});

test('preserves every tab object while changing only their order', () => {
  const reordered = reorderTabItems(tabs, 'd', 'a', 'after');

  assert.deepEqual(ids(reordered), ['a', 'd', 'b', 'c']);
  assert.equal(reordered[0], tabs[0]);
  assert.equal(reordered[1], tabs[3]);
  assert.equal(reordered[2], tabs[1]);
  assert.equal(reordered[3], tabs[2]);
});

test('uses the target midpoint to choose the insertion edge', () => {
  assert.equal(getTabDropPlacement(124, 100, 50), 'before');
  assert.equal(getTabDropPlacement(125, 100, 50), 'after');
  assert.equal(getTabDropPlacement(149, 100, 50), 'after');
});

test('starts pointer dragging only after meaningful movement', () => {
  assert.equal(hasExceededTabDragThreshold(100, 100, 103, 103), false);
  assert.equal(hasExceededTabDragThreshold(100, 100, 104, 103), true);
  assert.equal(hasExceededTabDragThreshold(100, 100, 96, 97), true);
});
