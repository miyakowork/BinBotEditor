import test from 'node:test';
import assert from 'node:assert/strict';
import { isFocusEligible } from '../src/utils/focusEligibility.ts';
import { registerEditorFocusFallback, restoreDialogFocus, restoreEditorFocus } from '../src/utils/focusCoordinator.ts';

test('editor commands target the live view only while it is registered', () => {
  let focused = 0;
  const unregister = registerEditorFocusFallback(() => { focused += 1; });
  restoreEditorFocus();
  assert.equal(focused, 1);
  unregister();
  restoreEditorFocus();
  assert.equal(focused, 1);
});

test('stale editor fallback cleanup preserves the newer owner', () => {
  let olderFocused = 0;
  let newerFocused = 0;
  const unregisterOlder = registerEditorFocusFallback(() => { olderFocused += 1; });
  const unregisterNewer = registerEditorFocusFallback(() => { newerFocused += 1; });
  unregisterOlder();
  restoreEditorFocus();
  assert.equal(olderFocused, 0);
  assert.equal(newerFocused, 1);
  unregisterNewer();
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

test('nested dialog recovery retries an enabled input and never steals an existing focus', () => {
  const body = {};
  const calls: string[] = [];
  const unregister = registerEditorFocusFallback(() => calls.push('editor'));
  let disabled = true;
  let nested = true;
  const input = {
    isConnected: true,
    matches: (selector: string) => disabled && selector === ':disabled',
    closest: () => null,
    getClientRects: () => [{}],
    focus: (options: FocusOptions) => {
      assert.equal(options.preventScroll, true);
      calls.push('input');
    },
  } as unknown as HTMLElement;
  const doc = { body, activeElement: body, querySelector: () => nested ? {} : null };
  const recover = () => restoreDialogFocus(input, doc as unknown as Document);
  recover();
  assert.deepEqual(calls, []);
  disabled = false;
  recover();
  assert.deepEqual(calls, ['input']);
  doc.activeElement = input;
  recover();
  assert.deepEqual(calls, ['input']);
  disabled = true;
  doc.activeElement = body;
  nested = false;
  recover();
  assert.deepEqual(calls, ['input', 'editor']);
  unregister();
});
