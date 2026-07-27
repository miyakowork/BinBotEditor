import type { ToolResult } from './timeTools.ts';

export interface ParsedCurl {
  method: string;
  url: string;
  query: Array<{ name: string; value: string }>;
  headers: Array<{ name: string; value: string }>;
  body: string | null;
  warnings: string[];
  followRedirects?: boolean;
}

type QuoteState = 'bare' | 'single' | 'double';

export function tokenizeCurlCommand(input: string): ToolResult<string[]> {
  const tokens: string[] = [];
  let current = '';
  let tokenStarted = false;
  let state: QuoteState = 'bare';

  const pushCurrent = () => {
    if (!tokenStarted) return;
    tokens.push(current);
    current = '';
    tokenStarted = false;
  };

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];

    if (state === 'single') {
      if (char === "'") {
        state = 'bare';
      } else {
        current += char;
      }
      continue;
    }

    if (state === 'double') {
      if (char === '"') {
        state = 'bare';
        continue;
      }
      if (char === '\\') {
        const next = input[index + 1];
        if (next === undefined) return { ok: false, error: 'cURL 命令末尾存在未完成的转义。' };
        if (next === '\n') {
          index += 1;
          continue;
        }
        if (next === '\r' && input[index + 2] === '\n') {
          index += 2;
          continue;
        }
        current += next;
        index += 1;
        continue;
      }
      current += char;
      continue;
    }

    if (/\s/.test(char)) {
      pushCurrent();
      continue;
    }
    if (char === "'") {
      state = 'single';
      tokenStarted = true;
      continue;
    }
    if (char === '"') {
      state = 'double';
      tokenStarted = true;
      continue;
    }
    if (char === '\\') {
      const next = input[index + 1];
      if (next === undefined) return { ok: false, error: 'cURL 命令末尾存在未完成的转义。' };
      if (next === '\n') {
        index += 1;
        continue;
      }
      if (next === '\r' && input[index + 2] === '\n') {
        index += 2;
        continue;
      }
      current += next;
      tokenStarted = true;
      index += 1;
      continue;
    }
    current += char;
    tokenStarted = true;
  }

  if (state !== 'bare') return { ok: false, error: 'cURL 命令中存在未闭合的引号。' };
  pushCurrent();
  return { ok: true, value: tokens };
}

const DATA_OPTIONS = new Set([
  '-d',
  '--data',
  '--data-raw',
  '--data-binary',
  '--data-urlencode',
]);

const UNSUPPORTED_VALUE_OPTIONS = new Set([
  '-o', '--output',
  '-u', '--user', '--cacert', '--cert', '--connect-timeout', '--key', '--max-time', '--proxy',
  '-F', '--form', '--form-string',
]);

const HEADER_VALUE_OPTIONS: Record<string, string> = {
  '-A': 'User-Agent',
  '--user-agent': 'User-Agent',
  '-b': 'Cookie',
  '--cookie': 'Cookie',
  '-e': 'Referer',
  '--referer': 'Referer',
};

function isHeaderValueOption(option: string): boolean {
  return Object.prototype.hasOwnProperty.call(HEADER_VALUE_OPTIONS, option);
}

function executableIsCurl(token: string): boolean {
  return token === 'curl' || token === 'curl.exe' || /(?:^|[\\/])curl(?:\.exe)?$/i.test(token);
}

function parseHeader(value: string): ToolResult<{ name: string; value: string }> {
  const colon = value.indexOf(':');
  if (colon <= 0) return { ok: false, error: `请求头格式无效：${value}` };
  const name = value.slice(0, colon).trim();
  if (!name) return { ok: false, error: `请求头名称不能为空：${value}` };
  return { ok: true, value: { name, value: value.slice(colon + 1).trimStart() } };
}

export function parseCurlCommand(input: string): ToolResult<ParsedCurl> {
  const tokenized = tokenizeCurlCommand(input);
  if (!tokenized.ok) return tokenized;
  const tokens = tokenized.value;
  if (tokens.length === 0) return { ok: false, error: '请输入 cURL 命令。' };
  if (!executableIsCurl(tokens[0])) return { ok: false, error: '命令必须以 curl 开头。' };

  let explicitMethod: string | null = null;
  let url: string | null = null;
  const headers: ParsedCurl['headers'] = [];
  const dataParts: string[] = [];
  const warnings: string[] = [];
  let optionsEnded = false;
  let followRedirects: boolean | undefined;

  const requireNext = (index: number, option: string): ToolResult<string> => {
    const value = tokens[index + 1];
    if (value === undefined || (!optionsEnded && value.startsWith('-'))) {
      return { ok: false, error: `选项 ${option} 缺少参数。` };
    }
    return { ok: true, value };
  };

  for (let index = 1; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!optionsEnded && token === '--') {
      optionsEnded = true;
      continue;
    }

    const equals = !optionsEnded && token.startsWith('--') ? token.indexOf('=') : -1;
    const option = equals > 0 ? token.slice(0, equals) : token;
    const inlineValue = equals > 0 ? token.slice(equals + 1) : null;

    if (!optionsEnded && (option === '--url' || option === '-X' || option === '--request' || option === '-H' || option === '--header' || DATA_OPTIONS.has(option) || isHeaderValueOption(option))) {
      const required = inlineValue === null ? requireNext(index, option) : { ok: true as const, value: inlineValue };
      if (!required.ok) return required;
      if (inlineValue === null) index += 1;

      if (option === '--url') {
        if (url !== null) return { ok: false, error: '检测到多个请求 URL。' };
        url = required.value;
      } else if (option === '-X' || option === '--request') {
        if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(required.value)) {
          return { ok: false, error: `请求方法无效：${required.value}` };
        }
        explicitMethod = required.value.toUpperCase();
      } else if (option === '-H' || option === '--header') {
        const header = parseHeader(required.value);
        if (!header.ok) return header;
        headers.push(header.value);
      } else if (isHeaderValueOption(option)) {
        headers.push({ name: HEADER_VALUE_OPTIONS[option], value: required.value });
      } else {
        dataParts.push(required.value);
      }
      continue;
    }

    if (!optionsEnded && (option === '-L' || option === '--location')) {
      followRedirects = true;
      continue;
    }

    if (!optionsEnded && token.startsWith('-X') && token.length > 2) {
      const method = token.slice(2);
      if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(method)) return { ok: false, error: `请求方法无效：${method}` };
      explicitMethod = method.toUpperCase();
      continue;
    }

    if (!optionsEnded && token.startsWith('-')) {
      warnings.push(`暂未解析选项：${option}`);
      if (UNSUPPORTED_VALUE_OPTIONS.has(option) && inlineValue === null) {
        const required = requireNext(index, option);
        if (!required.ok) return required;
        index += 1;
      }
      continue;
    }

    if (url !== null) return { ok: false, error: '检测到多个请求 URL。' };
    url = token;
  }

  if (!url) return { ok: false, error: 'cURL 命令中缺少请求 URL。' };

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    return { ok: false, error: `请求 URL 无效：${url}` };
  }

  return {
    ok: true,
    value: {
      method: explicitMethod ?? (dataParts.length > 0 ? 'POST' : 'GET'),
      url,
      query: Array.from(parsedUrl.searchParams, ([name, value]) => ({ name, value })),
      headers,
      body: dataParts.length > 0 ? dataParts.join('&') : null,
      warnings,
      ...(followRedirects === undefined ? {} : { followRedirects }),
    },
  };
}
