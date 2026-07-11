import type { SupportedFormatLanguage } from './types.ts';

export interface FormatterSpec {
  engine: 'prettier' | 'ruff' | 'kotlin';
  parser?: string;
}

export const FORMATTER_SPECS = {
  javascript: { engine: 'prettier', parser: 'babel' },
  typescript: { engine: 'prettier', parser: 'typescript' },
  json: { engine: 'prettier', parser: 'json' },
  css: { engine: 'prettier', parser: 'css' },
  scss: { engine: 'prettier', parser: 'scss' },
  html: { engine: 'prettier', parser: 'html' },
  markdown: { engine: 'prettier', parser: 'markdown' },
  yaml: { engine: 'prettier', parser: 'yaml' },
  shell: { engine: 'prettier', parser: 'sh' },
  dockerfile: { engine: 'prettier', parser: 'dockerfile' },
  java: { engine: 'prettier', parser: 'java' },
  php: { engine: 'prettier', parser: 'php' },
  python: { engine: 'ruff' },
  kotlin: { engine: 'kotlin' },
} satisfies Record<SupportedFormatLanguage, FormatterSpec>;

export function isFormatLanguage(language: string): language is SupportedFormatLanguage {
  return Object.prototype.hasOwnProperty.call(FORMATTER_SPECS, language);
}
