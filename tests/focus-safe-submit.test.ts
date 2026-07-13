import test from 'node:test';
import assert from 'node:assert/strict';
import { preservesNativeSubmitClick, submitOnPrimaryPointer } from '../src/utils/focusSafeSubmit.ts';

test('primary pointer submit prevents compatibility default and requests one form submit', () => {
  let prevented = 0;
  let submitted = 0;
  const button = {} as HTMLButtonElement;
  Object.assign(button, {
    form: { requestSubmit: (submitter: HTMLButtonElement) => {
      assert.equal(submitter, button);
      submitted += 1;
    } },
  });
  const handled = submitOnPrimaryPointer({
    button: 0,
    defaultPrevented: false,
    preventDefault: () => { prevented += 1; },
    currentTarget: button,
  });

  assert.equal(handled, true);
  assert.equal(prevented, 1);
  assert.equal(submitted, 1);
});

test('non-primary or canceled pointer does not submit', () => {
  let submitted = 0;
  const currentTarget = { form: { requestSubmit: () => { submitted += 1; } } } as unknown as HTMLButtonElement;
  for (const event of [
    { button: 1, defaultPrevented: false },
    { button: 0, defaultPrevented: true },
  ]) {
    assert.equal(submitOnPrimaryPointer({
      ...event,
      preventDefault: () => assert.fail('rejected pointer must not prevent default'),
      currentTarget,
    }), false);
  }
  assert.equal(submitted, 0);
});

test('keyboard submit stays outside pointer helper for one native default path', () => {
  assert.equal(preservesNativeSubmitClick(0), true);
  assert.equal(preservesNativeSubmitClick(1), false);
});
