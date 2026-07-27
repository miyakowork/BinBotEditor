import type {
  HttpBodyKind,
  HttpKeyValue,
  HttpRequestDraft,
} from '../types.ts';
import type { ParsedCurl } from './curlParser.ts';
import { createHttpKeyValue } from './toolTabs.ts';

export interface HttpRequestPayload {
  method: string;
  url: string;
  headers: Array<{ name: string; value: string }>;
  body: string | null;
  followRedirects: boolean;
}

export type HttpRequestValidation =
  | { ok: true; value: HttpRequestPayload }
  | { ok: false; error: string };

const HTTP_METHOD_PATTERN = /^[A-Za-z][A-Za-z0-9-]*$/;

function hasHeader(headers: HttpKeyValue[], name: string): boolean {
  const normalized = name.toLowerCase();
  return headers.some((header) => header.enabled && header.name.trim().toLowerCase() === normalized);
}

function contentTypeForBody(bodyKind: HttpBodyKind): string | null {
  switch (bodyKind) {
    case 'json': return 'application/json';
    case 'form': return 'application/x-www-form-urlencoded';
    case 'text': return 'text/plain; charset=utf-8';
    default: return null;
  }
}

export function createHttpDraftFromCurl(parsed: ParsedCurl): HttpRequestDraft {
  let url = parsed.url;
  try {
    const parsedUrl = new URL(parsed.url);
    parsedUrl.search = '';
    parsedUrl.hash = '';
    url = parsedUrl.toString();
  } catch {
    // The cURL parser has already validated this URL. Keep the original value if a future URL form differs.
  }

  const contentType = parsed.headers.find((header) => header.name.toLowerCase() === 'content-type')?.value ?? '';
  const bodyKind: HttpBodyKind = parsed.body === null
    ? 'none'
    : /application\/json|\+json/i.test(contentType) || isJson(parsed.body)
      ? 'json'
      : /application\/x-www-form-urlencoded/i.test(contentType)
        ? 'form'
        : 'text';

  return {
    method: parsed.method,
    url,
    query: parsed.query.map(({ name, value }) => createHttpKeyValue(name, value)),
    headers: parsed.headers.map(({ name, value }) => createHttpKeyValue(name, value)),
    bodyKind,
    body: parsed.body ?? '',
    followRedirects: parsed.followRedirects ?? true,
  };
}

function isJson(value: string): boolean {
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

export function buildHttpRequestPayload(draft: HttpRequestDraft): HttpRequestValidation {
  const method = draft.method.trim().toUpperCase();
  if (!HTTP_METHOD_PATTERN.test(method)) return { ok: false, error: '请求方法无效。' };
  if (!draft.url.trim()) return { ok: false, error: '请输入请求 URL。' };

  let url: URL;
  try {
    url = new URL(draft.url.trim());
  } catch {
    return { ok: false, error: '请求 URL 无效。' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: '仅支持 http:// 和 https:// 请求。' };
  }

  for (const query of draft.query) {
    if (!query.enabled || !query.name.trim()) continue;
    url.searchParams.append(query.name, query.value);
  }

  const headers = draft.headers
    .filter((header) => header.enabled && header.name.trim())
    .map((header) => ({ name: header.name.trim(), value: header.value }));
  const defaultContentType = contentTypeForBody(draft.bodyKind);
  if (draft.bodyKind !== 'none' && defaultContentType && !hasHeader(draft.headers, 'content-type')) {
    headers.push({ name: 'Content-Type', value: defaultContentType });
  }

  return {
    ok: true,
    value: {
      method,
      url: url.toString(),
      headers,
      body: draft.bodyKind === 'none' ? null : draft.body,
      followRedirects: draft.followRedirects,
    },
  };
}

export function hasHttpDraftContent(draft: HttpRequestDraft): boolean {
  return Boolean(
    draft.url.trim()
    || draft.query.some((row) => row.name || row.value)
    || draft.headers.some((row) => row.name || row.value)
    || draft.body,
  );
}
