import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captureFocusTarget,
  pushFocusLayer,
  registerEditorFocusFallback,
  restoreFocusLayer,
  scheduleFocus,
} from '../src/utils/focusCoordinator.ts';
import { isFocusEligible } from '../src/utils/focusEligibility.ts';
import {
  getTemporaryFocusCandidates,
  handleTemporaryFocusKeyDown,
} from '../src/utils/temporaryFocusKeydown.ts';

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
    matches: () => false,
    closest: () => null,
    getClientRects: () => [{}],
    ownerDocument: { defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) } },
    focus: ({ preventScroll }: FocusOptions) => calls.push(Boolean(preventScroll)),
  } as unknown as HTMLElement;
  const outer = pushFocusLayer(target);
  const inner = pushFocusLayer(target);
  assert.equal(restoreFocusLayer(inner), true);
  assert.equal(restoreFocusLayer(outer), true);
  assert.deepEqual(calls, [true, true]);
});

test('out-of-order cleanup defers restoration and leaves no stale layer', () => {
  const restored: string[] = [];
  const target = (name: string) => ({
    isConnected: true,
    matches: () => false,
    closest: () => null,
    getClientRects: () => [{}],
    ownerDocument: { defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) } },
    focus: ({ preventScroll }: FocusOptions) => restored.push(`${name}:${preventScroll}`),
  }) as unknown as HTMLElement;
  const outer = pushFocusLayer(target('outer'));
  const inner = pushFocusLayer(target('inner'));

  assert.equal(restoreFocusLayer(outer), false);
  assert.equal(restoreFocusLayer(inner), true);
  const fresh = pushFocusLayer(target('fresh'));
  assert.equal(restoreFocusLayer(fresh), true);

  assert.deepEqual(restored, ['inner:true', 'fresh:true']);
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

test('nested Escape closes only the innermost layer before LIFO outer cleanup', () => {
  const restored: string[] = [];
  const target = (name: string) => ({
    isConnected: true,
    matches: () => false,
    closest: () => null,
    getClientRects: () => [{}],
    ownerDocument: { defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) } },
    focus: () => restored.push(name),
  }) as unknown as HTMLElement;
  const outerToken = pushFocusLayer(target('outer'));
  const innerToken = pushFocusLayer(target('inner'));
  const closed: string[] = [];
  const handlingOrder: string[] = [];
  let propagationStopped = false;
  const event = {
    key: 'Escape',
    shiftKey: false,
    preventDefault: () => { handlingOrder.push('prevent'); },
    stopPropagation: () => {
      handlingOrder.push('stop');
      propagationStopped = true;
    },
  } as unknown as KeyboardEvent;
  const container = {} as HTMLElement;

  handleTemporaryFocusKeyDown(event, container, () => {
    handlingOrder.push('inner');
    closed.push('inner');
    assert.equal(restoreFocusLayer(innerToken), true);
  }, null);
  if (!propagationStopped) {
    handleTemporaryFocusKeyDown(event, container, () => closed.push('outer'), null);
  }

  assert.deepEqual(closed, ['inner']);
  assert.deepEqual(handlingOrder, ['prevent', 'stop', 'inner']);
  assert.deepEqual(restored, ['inner']);
  assert.equal(restoreFocusLayer(outerToken), true);
  assert.deepEqual(restored, ['inner', 'outer']);
});

test('temporary focus candidates exclude disconnected, hidden, inert, disabled, and untabbable elements', () => {
  const candidate = (
    overrides: Partial<{
      isConnected: boolean;
      tabIndex: number;
      disabled: boolean;
      blockedAncestor: boolean;
      visible: boolean;
    }> = {},
  ) => {
    const settings = {
      isConnected: true,
      tabIndex: 0,
      disabled: false,
      blockedAncestor: false,
      visible: true,
      ...overrides,
    };
    return {
      isConnected: settings.isConnected,
      tabIndex: settings.tabIndex,
      matches: (selector: string) => selector === ':disabled' && settings.disabled,
      closest: () => settings.blockedAncestor ? {} : null,
      getClientRects: () => settings.visible ? [{}] : [],
      ownerDocument: {
        defaultView: {
          getComputedStyle: () => ({ visibility: settings.visible ? 'visible' : 'hidden' }),
        },
      },
    } as unknown as HTMLElement;
  };
  const eligible = candidate();
  const candidates = [
    eligible,
    candidate({ isConnected: false }),
    candidate({ visible: false }),
    candidate({ blockedAncestor: true }),
    candidate({ disabled: true }),
    candidate({ tabIndex: -1 }),
  ];
  const container = {
    querySelectorAll: () => candidates,
  } as unknown as HTMLElement;

  assert.deepEqual(getTemporaryFocusCandidates(container), [eligible]);
});

test('restoration eligibility rejects hidden and non-rendered targets', () => {
  const target = (overrides: Record<string, unknown> = {}) => ({
    isConnected: true,
    matches: () => false,
    closest: () => null,
    getClientRects: () => [{}],
    ownerDocument: { defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) } },
    ...overrides,
  }) as unknown as HTMLElement;

  assert.equal(isFocusEligible(target()), true);
  assert.equal(isFocusEligible(target({ matches: (selector: string) => selector === '[hidden]' })), false);
  assert.equal(isFocusEligible(target({ matches: (selector: string) => selector === '[aria-disabled="true"]' })), false);
  assert.equal(isFocusEligible(target({ closest: (selector: string) => selector.includes('[inert]') ? {} : null })), false);
  assert.equal(isFocusEligible(target({ closest: (selector: string) => selector.includes('[aria-hidden="true"]') ? {} : null })), false);
  assert.equal(isFocusEligible(target({ ownerDocument: { defaultView: { getComputedStyle: () => ({ display: 'none', visibility: 'visible' }) } } })), false);
  assert.equal(isFocusEligible(target({ getClientRects: () => [] })), false);
});

test('invalid restoration target falls back to CodeMirror', () => {
  let editorFocused = 0;
  const unregister = registerEditorFocusFallback(() => { editorFocused += 1; });
  const token = pushFocusLayer({
    isConnected: true,
    matches: () => false,
    closest: () => ({ hidden: true }),
    getClientRects: () => [{}],
    ownerDocument: { defaultView: { getComputedStyle: () => ({ display: 'block', visibility: 'visible' }) } },
    focus: () => assert.fail('hidden target must not receive focus'),
  } as unknown as HTMLElement);
  assert.equal(restoreFocusLayer(token), true);
  assert.equal(editorFocused, 1);
  unregister();
});
