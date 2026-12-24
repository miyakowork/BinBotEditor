import { applyEdits, format as formatJsonc, parse, visit } from 'jsonc-parser';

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

function rejectInvalidJson(error: number): never {
  throw new SyntaxError(JSON_ERROR_MESSAGES[error] ?? '语法错误');
}

// 只替换确实包含 JSON 对象或数组的字符串值，键名和其余原文保持不变。
// 外层允许 JSONC，内层保持严格 JSON，避免把近似 JSON 的普通文本误展开。
function expandJsonStrings(source: string, nested = false): string {
  const parts: string[] = [];
  let cursor = 0;
  visit(source, {
    onError: rejectInvalidJson,
    onLiteralValue(value, offset, length) {
      if (typeof value !== 'string' || !/^\s*[\[{]/.test(value)) return;
      try {
        const expanded = expandJsonStrings(value, true);
        parts.push(source.slice(cursor, offset), expanded);
        cursor = offset + length;
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
      }
    },
  }, { allowTrailingComma: !nested, disallowComments: nested });
  if (cursor === 0) return source;
  parts.push(source.slice(cursor));
  return parts.join('');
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
  const expanded = expandJsonStrings(source);
  const { text, issues } = formatJson(expanded);
  return issues.length ? expanded : text.trimEnd();
}

export function escapeJsonContent(source: string): string {
  return JSON.stringify(source).slice(1, -1);
}

export function unescapeJsonContent(source: string): string {
  return JSON.parse(`"${source}"`) as string;
}

export function compactJson(source: string): string {
  // 只复制数据标记的原文。单行剪贴板内容去掉注释、尾逗号，不修改源文件。
  const tokens: string[] = [];
  const copyLiteral = (_value: unknown, offset: number, length: number) => {
    tokens.push(source.slice(offset, offset + length));
  };
  const close = (delimiter: string) => {
    if (tokens[tokens.length - 1] === ',') tokens.pop();
    tokens.push(delimiter);
  };
  visit(source, {
    onError: rejectInvalidJson,
    onObjectBegin: () => { tokens.push('{'); },
    onObjectEnd: () => close('}'),
    onArrayBegin: () => { tokens.push('['); },
    onArrayEnd: () => close(']'),
    onObjectProperty: copyLiteral,
    onLiteralValue: copyLiteral,
    onSeparator: (separator) => { tokens.push(separator); },
  }, { allowTrailingComma: true });
  return tokens.join('');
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

// 格式化器按位置给出空白调整。一次拼接各片段，避免每次插入缩进都复制整个文档。
function applyFormattingEdits(source: string, edits: ReturnType<typeof formatJsonc>): string {
  const parts: string[] = [];
  let cursor = 0;
  for (const { offset, length, content } of edits) {
    if (offset < cursor) return applyEdits(source, edits);
    parts.push(source.slice(cursor, offset), content);
    cursor = offset + length;
  }
  parts.push(source.slice(cursor));
  return parts.join('');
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
    formatted = applyFormattingEdits(source, edits).replace(/\s+$/, '');
    formatted = formatted.length > 0 ? `${formatted}\n` : '';
  } catch {
    formatted = source;
  }
  return { text: formatted, issues: findJsonIssues(formatted) };
}
