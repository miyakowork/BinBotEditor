import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cursorTargetForContextMenu,
  getContextMenuAvailability,
  replacementForSelection,
} from '../src/editor/contextMenuActions.ts';

test('menu availability follows the selection only', () => {
  assert.deepEqual(
    getContextMenuAvailability({ from: 2, to: 5 }),
    { cut: true, copy: true, paste: true },
  );
  assert.deepEqual(
    getContextMenuAvailability({ from: 3, to: 3 }),
    { cut: false, copy: false, paste: false },
  );
});

test('right-click preserves a selection only when the position is inside it', () => {
  assert.equal(cursorTargetForContextMenu({ from: 2, to: 5 }, 4), null);
  assert.equal(cursorTargetForContextMenu({ from: 2, to: 5 }, 1), 1);
  assert.equal(cursorTargetForContextMenu({ from: 3, to: 3 }, 3), 3);
});

test('replacement plan replaces the selection and places the cursor after inserted text', () => {
  assert.deepEqual(replacementForSelection({ from: 2, to: 5 }, 'xy'), {
    changes: { from: 2, to: 5, insert: 'xy' },
    selection: { anchor: 4 },
  });
});
