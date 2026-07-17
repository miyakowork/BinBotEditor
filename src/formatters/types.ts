export type SupportedFormatLanguage =
  | 'json' | 'markdown' | 'yaml' | 'javascript' | 'css' | 'html'
  | 'python' | 'typescript' | 'shell' | 'dockerfile' | 'java'
  | 'scss' | 'php' | 'kotlin';

export interface FormatRange {
  from: number;
  to: number;
}

export interface TextEdit {
  from: number;
  to: number;
  insert: string;
}

export interface FormatRequest {
  language: string;
  text: string;
  filePath?: string;
  range?: FormatRange;
  tabWidth?: number;
}

export interface FormatResult {
  edits: TextEdit[];
  effectiveRange?: FormatRange;
}

export type FormatterErrorCode =
  | 'unsupported'
  | 'selection-required'
  | 'parse'
  | 'timeout'
  | 'engine'
  | 'stale';

export class FormatterError extends Error {
  public readonly code: FormatterErrorCode;

  constructor(
    code: FormatterErrorCode,
    message: string,
  ) {
    super(message);
    this.code = code;
    this.name = 'FormatterError';
  }
}
