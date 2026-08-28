import assert from 'node:assert/strict';
import test from 'node:test';
import { PositionEncoding, Workspace } from '@astral-sh/ruff-wasm-nodejs';
import { formatWithPrettier } from '../../src/formatters/prettierEngine.ts';
import { createRuffEngine } from '../../src/formatters/ruffEngine.ts';
import { FormatterWorkerClient } from '../../src/formatters/workerClient.ts';
import type { FormatRequest } from '../../src/formatters/types.ts';

const prettierCases = [
  ['javascript', 'const x={a:1,b:2}', 'const x = { a: 1, b: 2 };\n'],
  ['typescript', 'const x:{a:number}={a:1}', 'const x: { a: number } = { a: 1 };\n'],
  ['css', 'a{color:red}', 'a {\n  color: red;\n}\n'],
  ['scss', '$c:red;a{color:$c}', '$c: red;\na {\n  color: $c;\n}\n'],
  ['html', '<div><span>x</span></div>', '<div><span>x</span></div>\n'],
  ['markdown', '# title\n\n-   one', '# title\n\n- one\n'],
  ['yaml', 'a:  1\nb: [2,3]', 'a: 1\nb: [2, 3]\n'],
  ['shell', 'if true;then echo hi;fi', 'if true; then echo hi; fi\n'],
  ['dockerfile', 'FROM alpine\nRUN echo hi&&echo bye', 'FROM alpine\nRUN echo hi && echo bye\n'],
  ['java', 'class A{int x=1;}', 'class A {\n\n  int x = 1;\n}\n'],
  ['php', '<?php $x=[1,2];', '<?php $x = [1, 2];\n'],
] as const;

for (const [language, input, expected] of prettierCases) {
  test(`formats ${language} with its embedded Prettier parser`, async () => {
    assert.equal(await formatWithPrettier(input, language), expected);
  });
}

test('formats short JSON as multiline content with the requested indentation', async () => {
  assert.equal(
    await formatWithPrettier('{"a":1,"b":[2,3]}', 'json', undefined, 4),
    '{\n    "a": 1,\n    "b": [\n        2,\n        3\n    ]\n}\n',
  );
});

test('Shell formatting preserves heredoc body bytes', async () => {
  const input = "cat <<'EOF'\nif true; then echo hi; fi\nEOF";
  assert.equal(
    await formatWithPrettier(input, 'shell'),
    "cat << 'EOF'\nif true; then echo hi; fi\nEOF\n",
  );
});

test('Java formatting preserves text-block body bytes', async () => {
  const input = 'class A{String s="""\nclass B {\n\ninside\n""";}';
  assert.equal(
    await formatWithPrettier(input, 'java'),
    'class A {\n\n  String s = """\n    class B {\n\n    inside\n    """;\n}\n',
  );
});

test('formats Python with the pinned Ruff engine settings', async () => {
  const engine = await createRuffEngine({
    initialize: async () => undefined,
    Workspace,
    positionEncoding: PositionEncoding.Utf16,
  });

  assert.equal(engine.format('x={"a":1,"b":2}'), 'x = {"a": 1, "b": 2}\n');
});

class FakeWorker {
  readonly posted: unknown[] = [];
  terminated = false;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;

  postMessage(message: unknown): void {
    this.posted.push(message);
  }

  terminate(): void {
    this.terminated = true;
  }

  respond(data: unknown): void {
    this.onmessage?.({ data } as MessageEvent);
  }

  crash(message: string): void {
    this.onerror?.({ message } as ErrorEvent);
  }
}

const javascriptRequest: FormatRequest = {
  language: 'javascript',
  text: 'const x=1',
};

test('Worker client sends request envelopes and resolves matching responses', async () => {
  const worker = new FakeWorker();
  const client = new FormatterWorkerClient(() => worker as unknown as Worker, 100);
  const pending = client.format(javascriptRequest);

  assert.deepEqual(worker.posted, [{ id: 1, request: javascriptRequest }]);
  worker.respond({ id: 1, ok: true, formatted: 'const x = 1;\n' });

  assert.equal(await pending, 'const x = 1;\n');
});

test('Worker client preserves parser failures reported by the Worker', async () => {
  const worker = new FakeWorker();
  const client = new FormatterWorkerClient(() => worker as unknown as Worker, 100);
  const pending = client.format({ language: 'json', text: '{"a":' });

  worker.respond({
    id: 1,
    ok: false,
    code: 'parse',
    message: 'Unexpected token',
  });

  await assert.rejects(pending, { code: 'parse' });
});

test('Worker client rejects requests that exceed its timeout', async () => {
  const worker = new FakeWorker();
  const client = new FormatterWorkerClient(() => worker as unknown as Worker, 5);

  await assert.rejects(client.format(javascriptRequest), (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.equal(error.message, 'Formatting timed out after 5 ms');
    assert.equal('code' in error ? error.code : undefined, 'timeout');
    return true;
  });
});

test('Worker client rejects pending work and recreates a crashed Worker', async () => {
  const firstWorker = new FakeWorker();
  const secondWorker = new FakeWorker();
  const workers = [firstWorker, secondWorker];
  const client = new FormatterWorkerClient(
    () => workers.shift() as unknown as Worker,
    100,
  );
  const interrupted = client.format(javascriptRequest);

  firstWorker.crash('worker crashed');
  await assert.rejects(interrupted, { code: 'engine' });
  assert.equal(firstWorker.terminated, true);

  const retried = client.format(javascriptRequest);
  assert.deepEqual(secondWorker.posted, [{ id: 2, request: javascriptRequest }]);
  secondWorker.respond({ id: 2, ok: true, formatted: 'const x = 1;\n' });
  assert.equal(await retried, 'const x = 1;\n');
});

test('a delayed error from an old Worker cannot disrupt its replacement', async () => {
  const firstWorker = new FakeWorker();
  const secondWorker = new FakeWorker();
  const unusedWorker = new FakeWorker();
  const workers = [firstWorker, secondWorker, unusedWorker];
  const client = new FormatterWorkerClient(
    () => workers.shift() as unknown as Worker,
    100,
  );
  const delayedOldError = firstWorker.onerror;
  const interrupted = client.format(javascriptRequest);

  firstWorker.crash('worker crashed');
  await assert.rejects(interrupted, { code: 'engine' });
  assert.equal(firstWorker.onmessage, null);
  assert.equal(firstWorker.onerror, null);

  const replacementRequest = client.format(javascriptRequest);
  delayedOldError?.({ message: 'delayed old error' } as ErrorEvent);
  assert.equal(secondWorker.terminated, false);
  secondWorker.respond({ id: 2, ok: true, formatted: 'const x = 1;\n' });
  assert.equal(await replacementRequest, 'const x = 1;\n');
});

test('formatter Worker routes registry-backed requests and rejects other engines', async () => {
  const responses: unknown[] = [];
  const workerScope: {
    onmessage?: (event: MessageEvent) => Promise<void>;
    postMessage: (message: unknown) => void;
  } = {
    postMessage: (message) => responses.push(message),
  };
  const previousSelf = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', {
    configurable: true,
    value: workerScope,
  });

  try {
    await import('../../src/formatters/formatter.worker.ts');
    await workerScope.onmessage?.({
      data: { id: 41, request: javascriptRequest },
    } as MessageEvent);
    await workerScope.onmessage?.({
      data: { id: 42, request: { language: 'kotlin', text: 'class A' } },
    } as MessageEvent);
    await workerScope.onmessage?.({
      data: { id: 43, request: { language: 'json', text: '{"a":' } },
    } as MessageEvent);

    assert.equal(responses.length, 3);
    const parseResponse = responses[2] as {
      id: number;
      ok: boolean;
      code: string;
      message: string;
    };
    assert.deepEqual(responses.slice(0, 2), [
      { id: 41, ok: true, formatted: 'const x = 1;\n' },
      {
        id: 42,
        ok: false,
        code: 'engine',
        message: 'Unsupported embedded formatter: kotlin',
      },
    ]);
    assert.deepEqual(
      { ...parseResponse, message: undefined },
      { id: 43, ok: false, code: 'parse', message: undefined },
    );
    assert.match(parseResponse.message, /^Unexpected token/);
  } finally {
    if (previousSelf === undefined) {
      Reflect.deleteProperty(globalThis, 'self');
    } else {
      Object.defineProperty(globalThis, 'self', previousSelf);
    }
  }
});
