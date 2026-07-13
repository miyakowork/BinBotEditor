import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captureFocusTarget,
  pushFocusLayer,
  registerEditorFocusFallback,
  restoreFocusLayer,
} from '../src/utils/focusCoordinator.ts';

test('restores nested layers in LIFO order with preventScroll', () => {
  const calls: boolean[] = [];
  const target = {
    isConnected: true,
    matches: () => true,
    focus: ({ preventScroll }: FocusOptions) => calls.push(Boolean(preventScroll)),
  } as unknown as HTMLElement;
  const outer = pushFocusLayer(target);
  const inner = pushFocusLayer(target);
  assert.equal(restoreFocusLayer(outer), false);
  assert.equal(restoreFocusLayer(inner), true);
  assert.equal(restoreFocusLayer(outer), true);
  assert.deepEqual(calls, [true, true]);
});

test('falls back to the editor when the captured target is invalid', () => {
  let editorFocused = 0;
  const unregister = registerEditorFocusFallback(() => { editorFocused += 1; });
  const token = pushFocusLayer({
    isConnected: false,
    matches: () => false,
    focus: () => assert.fail('invalid target must not receive focus'),
  } as unknown as HTMLElement);
  assert.equal(restoreFocusLayer(token), true);
  assert.equal(editorFocused, 1);
  unregister();
});

test('captures only restorable active elements', () => {
  assert.equal(captureFocusTarget(null), null);
});
