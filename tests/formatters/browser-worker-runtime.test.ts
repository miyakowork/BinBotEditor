import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { Worker as NodeWorker } from 'node:worker_threads';
import { build } from 'vite';

const repoRoot = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

async function findFormatterWorker(directory: string): Promise<string> {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      try {
        return await findFormatterWorker(path);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    } else if (/^formatter\.worker-.*\.js$/.test(entry.name)) {
      return path;
    }
  }
  throw Object.assign(new Error('Emitted formatter worker was not found'), { code: 'ENOENT' });
}

function runBrowserResolvedWorker(workerPath: string, requests: unknown[]): Promise<unknown[]> {
  const workerUrl = pathToFileURL(workerPath).href;
  const wrapperSource = `
    import { readFile } from 'node:fs/promises';
    import { readFileSync } from 'node:fs';
    import { parentPort } from 'node:worker_threads';

    Object.defineProperty(globalThis, 'process', {
      configurable: true,
      value: undefined,
      writable: true,
    });
    globalThis.WorkerGlobalScope = class WorkerGlobalScope {};
    globalThis.self = globalThis;
    globalThis.postMessage = (message) => parentPort.postMessage({ type: 'response', message });
    globalThis.XMLHttpRequest = class XMLHttpRequest {
      open(_method, url, async = true) {
        this.url = new URL(url);
        this.async = async;
      }
      send() {
        const toArrayBuffer = (bytes) => bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        );
        if (!this.async) {
          this.response = toArrayBuffer(readFileSync(this.url));
          this.status = 0;
          return;
        }
        readFile(this.url).then((bytes) => {
          this.response = toArrayBuffer(bytes);
          this.status = 0;
          this.onload?.();
        }, (error) => this.onerror?.(error));
      }
    };
    const nativeFetch = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.protocol !== 'file:') return nativeFetch(input, init);
      const bytes = await readFile(url);
      return new Response(bytes, { headers: { 'Content-Type': 'application/wasm' } });
    };

    await import(${JSON.stringify(workerUrl)});
    parentPort.on('message', (data) => globalThis.onmessage({ data }));
    parentPort.postMessage({ type: 'ready' });
  `;
  const wrapperUrl = new URL(`data:text/javascript,${encodeURIComponent(wrapperSource)}`);
  const worker = new NodeWorker(wrapperUrl);

  return new Promise((resolve, reject) => {
    const responses: unknown[] = [];
    let nextRequest = 0;
    const timeout = setTimeout(() => {
      void worker.terminate();
      reject(new Error('Timed out waiting for emitted formatter worker'));
    }, 20_000);

    worker.on('message', (message) => {
      if (message?.type === 'ready') {
        worker.postMessage(requests[nextRequest++]);
        return;
      }
      if (message?.type === 'response') {
        responses.push(message.message);
        if (nextRequest < requests.length) {
          worker.postMessage(requests[nextRequest++]);
        } else {
          clearTimeout(timeout);
          void worker.terminate();
          resolve(responses);
        }
      }
    });
    worker.on('error', (error) => {
      clearTimeout(timeout);
      void worker.terminate();
      reject(error);
    });
  });
}

test('emitted browser worker formats shell, Java, PHP, and indentation-aware JSON without project filesystem access', async () => {
  const outputRoot = await mkdtemp(join(tmpdir(), 'binbot-formatter-worker-'));
  try {
    await build({
      root: repoRoot,
      configFile: join(repoRoot, 'vite.config.ts'),
      logLevel: 'silent',
      build: { outDir: outputRoot, emptyOutDir: true },
    });
    const workerPath = await findFormatterWorker(outputRoot);
    const responses = await runBrowserResolvedWorker(workerPath, [
      {
        id: 73,
        request: {
          language: 'shell',
          text: 'if true;then echo hi;fi',
        },
      },
      {
        id: 74,
        request: {
          language: 'java',
          text: 'class A{int x=1;}',
        },
      },
      {
        id: 75,
        request: {
          language: 'php',
          text: '<?php $x=[1,2];',
        },
      },
      {
        id: 76,
        request: {
          language: 'json',
          text: '{"a":1,"b":[2,3]}',
          tabWidth: 4,
        },
      },
      {
        id: 77,
        request: {
          language: 'json',
          text: '{"a":',
        },
      },
    ]);

    assert.equal(responses.length, 5);
    const parseResponse = responses[4] as {
      id: number;
      ok: boolean;
      code: string;
      message: string;
    };
    assert.deepEqual(responses.slice(0, 4), [
      {
        id: 73,
        ok: true,
        formatted: 'if true; then echo hi; fi\n',
      },
      {
        id: 74,
        ok: true,
        formatted: 'class A {\n\n  int x = 1;\n}\n',
      },
      {
        id: 75,
        ok: true,
        formatted: '<?php $x = [1, 2];\n',
      },
      {
        id: 76,
        ok: true,
        formatted: '{\n    "a": 1,\n    "b": [\n        2,\n        3\n    ]\n}\n',
      },
    ]);
    assert.deepEqual(
      { ...parseResponse, message: undefined },
      { id: 77, ok: false, code: 'parse', message: undefined },
    );
    assert.match(parseResponse.message, /^Unexpected token/);
  } finally {
    await rm(outputRoot, { recursive: true, force: true });
  }
});
