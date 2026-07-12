import { buildFormatEdits } from './edits.ts';
import { formatKotlin } from './kotlinEngine.ts';
import { FORMATTER_SPECS, isFormatLanguage } from './languages.ts';
import { FormatterError, type FormatRequest, type FormatResult } from './types.ts';
import { FormatterWorkerClient } from './workerClient.ts';

export interface FormatterBackends {
  formatEmbedded(request: FormatRequest): Promise<string>;
  formatKotlin(text: string): Promise<string>;
}

let workerClient: FormatterWorkerClient | undefined;

const defaultBackends: FormatterBackends = {
  formatEmbedded: (request) => {
    workerClient ??= new FormatterWorkerClient();
    return workerClient.format(request);
  },
  formatKotlin,
};

export async function formatSource(
  request: FormatRequest,
  backends: FormatterBackends = defaultBackends,
): Promise<FormatResult> {
  if (!isFormatLanguage(request.language)) {
    throw new FormatterError(
      'unsupported',
      `Formatting is not supported for ${request.language}`,
    );
  }

  const spec = FORMATTER_SPECS[request.language];
  const formatted = spec.engine === 'kotlin'
    ? await backends.formatKotlin(request.text)
    : await backends.formatEmbedded(request);

  return { edits: buildFormatEdits(request.text, formatted, request.range) };
}
