import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captureFocusTarget,
  pushFocusLayer,
  registerEditorFocusFallback,
  restoreFocusLayer,
  scheduleFocus,
} from '../src/utils/focusCoordinator.ts';

function withFakeAnimationFrames(
  run: (flush: (frame: number) => void) => void,
): void {
  const globals = globalThis as typeof globalThis & {
    requestAnimationFrame?: typeof requestAnimationFrame;
    cancelAnimationFrame?: typeof cancelAnimationFrame;
  };
  const originalRequest = globals.requestAnimationFrame;
  const originalCancel = globals.cancelAnimationFrame;
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 1;
  globals.requestAnimationFrame = (callback) => {
    const frame = nextFrame++;
    frames.set(frame, callback);
    return frame;
  };
  globals.cancelAnimationFrame = (frame) => {
    frames.delete(frame);
  };

  try {
    run((frame) => {
      const callback = frames.get(frame);
      frames.delete(frame);
      callback?.(0);
    });
  } finally {
    if (originalRequest) globals.requestAnimationFrame = originalRequest;
    else delete globals.requestAnimationFrame;
    if (originalCancel) globals.cancelAnimationFrame = originalCancel;
    else delete globals.cancelAnimationFrame;
  }
}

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

test('newer scheduled focus supersedes the older action', () => {
  withFakeAnimationFrames((flush) => {
    const calls: string[] = [];
    scheduleFocus(() => calls.push('older'));
    scheduleFocus(() => calls.push('newer'));
    flush(1);
    flush(2);
    assert.deepEqual(calls, ['newer']);
  });
});

test('stale scheduled cleanup cannot cancel a newer action', () => {
  withFakeAnimationFrames((flush) => {
    const calls: string[] = [];
    const cancelOlder = scheduleFocus(() => calls.push('older'));
    scheduleFocus(() => calls.push('newer'));
    cancelOlder();
    flush(2);
    assert.deepEqual(calls, ['newer']);
  });
});

test('current scheduled cleanup cancels its own action', () => {
  withFakeAnimationFrames((flush) => {
    let focused = 0;
    const cancel = scheduleFocus(() => { focused += 1; });
    cancel();
    flush(1);
    assert.equal(focused, 0);
  });
});

test('stale editor fallback cleanup preserves the newer owner', () => {
  let olderFocused = 0;
  let newerFocused = 0;
  const unregisterOlder = registerEditorFocusFallback(() => { olderFocused += 1; });
  const unregisterNewer = registerEditorFocusFallback(() => { newerFocused += 1; });
  unregisterOlder();
  const token = pushFocusLayer(null);
  assert.equal(restoreFocusLayer(token), true);
  assert.equal(olderFocused, 0);
  assert.equal(newerFocused, 1);
  unregisterNewer();
});
