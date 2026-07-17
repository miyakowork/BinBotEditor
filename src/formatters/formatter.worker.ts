import { FORMATTER_SPECS, isFormatLanguage } from './languages.ts';
import { formatWithPrettier } from './prettierEngine.ts';
import { createRuffEngine } from './ruffEngine.ts';
import type { WorkerRequest, WorkerResponse } from './workerClient.ts';

interface FormatterWorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => Promise<void>) | null;
  postMessage(message: WorkerResponse): void;
}

const workerScope = self as unknown as FormatterWorkerScope;
let ruffEngine: ReturnType<typeof createRuffEngine> | undefined;
let serial = Promise.resolve();

workerScope.onmessage = (event) => {
  serial = serial.then(() => handleRequest(event.data));
  return serial;
};

async function handleRequest(message: WorkerRequest): Promise<void> {
  const { id, request } = message;

  try {
    if (!isFormatLanguage(request.language)) {
      throw new Error(`Unsupported embedded formatter: ${request.language}`);
    }

    const spec = FORMATTER_SPECS[request.language];
    let formatted: string;
    if (spec.engine === 'prettier') {
      formatted = await formatWithPrettier(
        request.text,
        request.language,
        request.range,
        request.tabWidth,
      );
    } else if (spec.engine === 'ruff') {
      ruffEngine ??= createRuffEngine();
      formatted = (await ruffEngine).format(request.text);
    } else {
      throw new Error(`Unsupported embedded formatter: ${request.language}`);
    }

    workerScope.postMessage({ id, ok: true, formatted });
  } catch (error) {
    workerScope.postMessage({
      id,
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}
