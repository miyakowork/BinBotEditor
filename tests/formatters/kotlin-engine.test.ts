import assert from 'node:assert/strict';
import test from 'node:test';
import { formatKotlin } from '../../src/formatters/kotlinEngine.ts';

test('invokes the fixed Kotlin formatting command with only source text', async () => {
  const calls: unknown[] = [];
  const fakeInvoke = async (command: string, args?: unknown): Promise<string> => {
    calls.push({ command, args });
    return 'class A {\n    val x = 1\n}\n';
  };

  assert.equal(
    await formatKotlin('class A{val x=1}', fakeInvoke),
    'class A {\n    val x = 1\n}\n',
  );
  assert.deepEqual(calls, [
    { command: 'format_kotlin', args: { text: 'class A{val x=1}' } },
  ]);
});
