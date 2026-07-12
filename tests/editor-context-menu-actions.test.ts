import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cursorTargetForContextMenu,
  getContextMenuAvailability,
  isFormatResultCurrent,
  replacementForSelection,
} from '../src/editor/contextMenuActions.ts';

test('menu availability follows language, selection, and busy state', () => {
  assert.deepEqual(
    getContextMenuAvailability('javascript', { from: 2, to: 5 }, false),
    { format: true, cut: true, copy: true, paste: true },
  );
  assert.deepEqual(
    getContextMenuAvailability('javascript', { from: 3, to: 3 }, false),
    { format: true, cut: false, copy: false, paste: false },
  );
  assert.deepEqual(
    getContextMenuAvailability('text', { from: 3, to: 3 }, false),
    { format: false, cut: false, copy: false, paste: false },
  );
  assert.equal(
    getContextMenuAvailability('javascript', { from: 2, to: 5 }, true).format,
    false,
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

test('format results require the same request, tab, and document', () => {
  const start = { requestId: 7, tabId: 'tab-a', document: 'const x=1' };
  assert.equal(isFormatResultCurrent(start, start), true);
  assert.equal(isFormatResultCurrent(start, { ...start, requestId: 8 }), false);
  assert.equal(isFormatResultCurrent(start, { ...start, tabId: 'tab-b' }), false);
  assert.equal(isFormatResultCurrent(start, { ...start, document: 'changed' }), false);
});
