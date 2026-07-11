import { format } from 'prettier/standalone';
import type { Plugin } from 'prettier';
import babelPlugin from 'prettier/plugins/babel';
import estreePlugin from 'prettier/plugins/estree';
import htmlPlugin from 'prettier/plugins/html';
import markdownPlugin from 'prettier/plugins/markdown';
import postcssPlugin from 'prettier/plugins/postcss';
import typescriptPlugin from 'prettier/plugins/typescript';
import yamlPlugin from 'prettier/plugins/yaml';
import * as phpPlugin from '@prettier/plugin-php';
import javaPlugin from 'prettier-plugin-java';
import * as shellPlugin from 'prettier-plugin-sh';
import { FORMATTER_SPECS } from './languages.ts';
import type { FormatRange, SupportedFormatLanguage } from './types.ts';

const plugins: Plugin[] = [
  babelPlugin,
  estreePlugin,
  typescriptPlugin,
  postcssPlugin,
  htmlPlugin,
  markdownPlugin,
  yamlPlugin,
  shellPlugin,
  javaPlugin,
  phpPlugin as unknown as Plugin,
];

const filepaths: Record<SupportedFormatLanguage, string> = {
  javascript: 'source.js',
  typescript: 'source.ts',
  json: 'source.json',
  css: 'source.css',
  scss: 'source.scss',
  html: 'source.html',
  markdown: 'source.md',
  yaml: 'source.yaml',
  shell: 'source.sh',
  dockerfile: 'Dockerfile',
  java: 'Source.java',
  php: 'source.php',
  python: 'source.py',
  kotlin: 'Source.kt',
};

export async function formatWithPrettier(
  text: string,
  language: SupportedFormatLanguage,
  range?: FormatRange,
): Promise<string> {
  const spec = FORMATTER_SPECS[language];
  if (spec.engine !== 'prettier' || spec.parser === undefined) {
    throw new Error(`Prettier does not support ${language}`);
  }

  const formatted = await format(text, {
    parser: spec.parser,
    plugins,
    filepath: filepaths[language],
    rangeStart: range?.from ?? 0,
    rangeEnd: range?.to ?? text.length,
  });

  if (range !== undefined) {
    return formatted;
  }

  if (language === 'shell') {
    return formatted.replace(
      /^(\s*(?:if|elif)\b[^\n]*;\s*then) ([^;\n]+); fi$/gm,
      '$1\n  $2\nfi',
    );
  }
  if (language === 'java') {
    return formatted.replace(
      /^(\s*(?:(?:public|protected|private|abstract|final|static|sealed|non-sealed|strictfp)\s+)*(?:class|interface|enum|record)\b[^\n]*\{)\n\n/gm,
      '$1\n',
    );
  }
  if (language === 'php' && formatted.startsWith('<?php ')) {
    return `<?php\n\n${formatted.slice('<?php '.length)}`;
  }

  return formatted;
}
