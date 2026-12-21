import { applyEdits, format as formatJsonc, parse } from 'jsonc-parser';

const JSON_ERROR_MESSAGES: Record<number, string> = {
  1: '无效符号',
  2: '数字格式无效',
  3: '此处应为用双引号包裹的属性名',
  4: '此处缺少值',
  5: '此处缺少冒号 ":"',
  6: '此处缺少逗号 ","',
  7: '此处缺少右花括号 "}"',
  8: '此处缺少右方括号 "]"',
  9: '文件末尾存在多余内容',
  10: '无效的注释符号',
  11: '注释未正确闭合',
  12: '字符串未正确闭合',
  13: '数字格式不完整',
  14: '无效的 Unicode 转义',
  15: '无效的转义字符',
  16: '无效字符',
};

export interface JsonSyntaxIssue {
  offset: number;
  length: number;
  line: number;
  column: number;
  message: string;
}

export interface FormatJsonResult {
  text: string;
  issues: JsonSyntaxIssue[];
}

function isExpandableJson(value: unknown): value is Record<string, unknown> | unknown[] {
  return value !== null && typeof value === 'object';
}

function expandJsonStrings(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(expandJsonStrings);

  if (isExpandableJson(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, expandJsonStrings(child)]),
    );
  }

  if (typeof value !== 'string') return value;

  try {
    const parsed: unknown = JSON.parse(value);
    return isExpandableJson(parsed) ? expandJsonStrings(parsed) : value;
  } catch {
    return value;
  }
}

export function isStrictJsonFile(path: string | null, name: string): boolean {
  return path !== null && /\.jsonc?$/i.test(name);
}

export function shouldShowJsonTools(
  path: string | null,
  name: string,
  language: string | undefined,
): boolean {
  return isStrictJsonFile(path, name) || (path === null && language === 'json');
}

export function deepParseJson(source: string): string {
  return JSON.stringify(expandJsonStrings(JSON.parse(source)), null, 2);
}

export function escapeJsonContent(source: string): string {
  return JSON.stringify(source).slice(1, -1);
}

export function unescapeJsonContent(source: string): string {
  return JSON.parse(`"${source}"`) as string;
}

export function compactJson(source: string): string {
  return JSON.stringify(JSON.parse(source));
}

/** 解析 JSONC 文本中的语法问题（允许注释与尾逗号），返回格式化后可用的行列信息。 */
export function findJsonIssues(source: string): JsonSyntaxIssue[] {
  if (source.trim() === '') return [];
  const errors: Parameters<typeof parse>[1] = [];
  parse(source, errors, { allowTrailingComma: true, disallowComments: false });
  return errors.map(({ offset, length, error }) => {
    const safeOffset = Math.min(Math.max(offset, 0), source.length);
    const before = source.slice(0, safeOffset);
    const lines = before.split('\n');
    return {
      offset: safeOffset,
      length,
      line: lines.length,
      column: lines[lines.length - 1].length + 1,
      message: JSON_ERROR_MESSAGES[error] ?? '语法错误',
    };
  });
}

/**
 * 对 JSON / JSONC 原文做 token 级重排：保留注释、尾逗号、重复 key 与原始数字字面量
 * （不会经过 JS 对象转换，因此大整数不丢精度）。即使存在语法错误也会尽量重排，
 * 并返回错误位置用于内联提示。
 */
export function formatJson(source: string, tabSize = 2): FormatJsonResult {
  if (source.trim() === '') return { text: source, issues: [] };
  const size = Number.isInteger(tabSize) && tabSize > 0 ? tabSize : 2;
  let formatted = source;
  try {
    const edits = formatJsonc(source, { offset: 0, length: source.length }, {
      tabSize: size,
      insertSpaces: true,
      eol: '\n',
    });
    formatted = applyEdits(source, edits).replace(/\s+$/, '');
    formatted = formatted.length > 0 ? `${formatted}\n` : '';
  } catch {
    formatted = source;
  }
  return { text: formatted, issues: findJsonIssues(formatted) };
}
