import type { FormatRequest, FormatterErrorCode } from './types.ts';

type WorkerFailureCode = Extract<FormatterErrorCode, 'parse' | 'engine'>;

export type WorkerRequest = { id: number; request: FormatRequest };
export type WorkerResponse =
  | { id: number; ok: true; formatted: string }
  | { id: number; ok: false; code: WorkerFailureCode; message: string };

interface PendingRequest {
  resolve: (formatted: string) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}

type WorkerFactory = () => Worker;

const defaultWorkerFactory: WorkerFactory = () => new Worker(
  new URL('./formatter.worker.ts', import.meta.url),
  { type: 'module' },
);

export class FormatterWorkerClient {
  private readonly pending = new Map<number, PendingRequest>();
  private readonly workerFactory: WorkerFactory;
  private readonly timeoutMs: number;
  private worker: Worker;
  private nextId = 1;

  constructor(
    workerFactory: WorkerFactory = defaultWorkerFactory,
    timeoutMs = 10_000,
  ) {
    this.workerFactory = workerFactory;
    this.timeoutMs = timeoutMs;
    this.worker = this.createWorker();
  }

  format(request: FormatRequest): Promise<string> {
    const id = this.nextId++;

    return new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(createFormatterError(
          'timeout',
          `Formatting timed out after ${this.timeoutMs} ms`,
        ));
      }, this.timeoutMs);

      this.pending.set(id, { resolve, reject, timeout });
      this.worker.postMessage({ id, request } satisfies WorkerRequest);
    });
  }

  private createWorker(): Worker {
    const worker = this.workerFactory();
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      if (worker !== this.worker) {
        return;
      }

      const response = event.data;
      const pending = this.pending.get(response.id);
      if (pending === undefined) {
        return;
      }

      clearTimeout(pending.timeout);
      this.pending.delete(response.id);
      if (response.ok) {
        pending.resolve(response.formatted);
      } else {
        pending.reject(createFormatterError(response.code, response.message));
      }
    };
    worker.onerror = (event) => {
      this.handleCrash(worker, event.message || 'Formatter Worker crashed');
    };
    return worker;
  }

  private handleCrash(worker: Worker, message: string): void {
    if (worker !== this.worker) {
      return;
    }

    worker.onmessage = null;
    worker.onerror = null;
    worker.terminate();
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timeout);
      pending.reject(createFormatterError('engine', message));
    }
    this.pending.clear();
    this.worker = this.createWorker();
  }
}

function createFormatterError(
  code: Extract<FormatterErrorCode, 'parse' | 'timeout' | 'engine'>,
  message: string,
): Error {
  return Object.assign(new Error(message), { name: 'FormatterError', code });
}
