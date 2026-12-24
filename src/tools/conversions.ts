import {
  compactJson, deepParseJson, escapeJsonContent, formatJson, unescapeJsonContent,
} from '../editor/jsonTools.ts';

export const actions = {
  json: ['格式化', '压缩', '转义', '反转义', '深度解析'],
  url: ['编码', '解码'],
  base64: ['编码', '解码'],
} as const;

export function convertText(tool: keyof typeof actions, action: string, source: string) {
  if (!source) return { value: '' };
  try {
    if (tool === 'json') {
      switch (action) {
        case '格式化': {
          const { text, issues: [issue] } = formatJson(source);
          const error = issue && `第 ${issue.line} 行，第 ${issue.column} 列 · ${issue.message}`;
          return { value: text, error };
        }
        case '压缩': return { value: compactJson(source) };
        case '转义': return { value: escapeJsonContent(source) };
        case '反转义': return { value: unescapeJsonContent(source) };
        case '深度解析': return { value: deepParseJson(source) };
        default: throw new Error('未知操作');
      }
    }
    if (tool === 'url') {
      return { value: action === '编码' ? encodeURIComponent(source) : decodeURIComponent(source) };
    }
    if (action === '编码') {
      const bytes = new TextEncoder().encode(source);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 8192) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      }
      return { value: btoa(binary) };
    }
    const bytes = Uint8Array.from(atob(source), ch => ch.charCodeAt(0));
    return { value: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) };
  } catch {
    const errors = {
      json: action === '反转义' ? '请检查转义字符' : '请检查 JSON 语法',
      url: '请检查 URL 百分号编码和 UTF-8 字符',
      base64: '请输入有效的 UTF-8 Base64 文本',
    };
    return { value: '', error: errors[tool] };
  }
}

export function generateUuids(count: number): string[] {
  if (!Number.isInteger(count) || count < 1 || count > 1000) throw new RangeError('请输入 1 到 1000 的整数');
  return Array.from({ length: count }, () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    // WebViews without a secure-context randomUUID still expose getRandomValues.
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  });
}

export type TimeField = '秒' | '毫秒' | '本地时间' | 'UTC';
const pad = (n: number, width = 2) => String(n).padStart(width, '0');

function dateText(date: Date, utc: boolean) {
  if (utc) return date.toISOString().replace('T', ' ').slice(0, -1);
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth()+1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

export function convertTime(field: TimeField, input: string): Record<TimeField, string> | null {
  const text = input.trim();
  let date: Date;
  if (field === '秒' || field === '毫秒') {
    if (!(field === '秒' ? /^-?\d+(?:\.\d{1,3})?$/ : /^-?\d+$/).test(text)) return null;
    date = new Date(Math.round(Number(text) * (field === '秒' ? 1000 : 1)));
  } else {
    const match = /^(\d{4}-\d\d-\d\d)(?:[ T](\d\d:\d\d)(?::(\d\d)(?:\.(\d{1,3}))?)?)?$/.exec(text);
    if (!match) return null;
    const normalized = `${match[1]} ${match[2] || '00:00'}:${match[3] || '00'}.${(match[4] || '').padEnd(3, '0')}`;
    const utc = field === 'UTC';
    date = new Date(normalized.replace(' ', 'T') + (utc ? 'Z' : ''));
    // Reject silent date overflow, such as February 30 or a skipped DST hour.
    if (isNaN(date.valueOf()) || dateText(date, utc) !== normalized) return null;
  }
  if (isNaN(date.valueOf()) || date.getUTCFullYear() < 0 || date.getUTCFullYear() > 9999 ||
      date.getFullYear() < 0 || date.getFullYear() > 9999) return null;
  return {
    秒: String(date.valueOf() / 1000), 毫秒: String(date.valueOf()),
    本地时间: dateText(date, false), UTC: dateText(date, true),
  };
}

export type ColorField = 'HEX' | 'RGB' | 'HSL';

function parseColor(field: ColorField, text: string): number[] | null {
  if (field === 'HEX') {
    if (!/^#?(?:[\da-f]{3}|[\da-f]{6})$/i.test(text)) return null;
    let hex = text.replace(/^#/, '');
    if (hex.length === 3) hex = hex.replace(/./g, '$&$&');
    return [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
  }
  const wrapped = /^(rgb|hsl)\((.*)\)$/i.exec(text);
  if (wrapped && wrapped[1].toUpperCase() !== field) return null;
  const raw = (wrapped?.[2] ?? text).trim();
  const parts = raw.includes(',') ? raw.split(/\s*,\s*/) : raw.split(/\s+/);
  if (parts.length !== 3) return null;
  if (field === 'RGB') {
    if (!parts.every(n => /^\d{1,3}$/.test(n) && Number(n) <= 255)) return null;
    return parts.map(Number);
  }
  if (!/^-?\d+(?:\.\d+)?(?:deg)?$/i.test(parts[0]) ||
      !parts.slice(1).every(n => /^\d+(?:\.\d+)?%?$/.test(n) && parseFloat(n) <= 100)) return null;
  const [hue, sat, light] = parts.map(n => parseFloat(n));
  if (!Number.isFinite(hue)) return null;
  const h = ((hue % 360) + 360) % 360;
  const l = light / 100;
  const a = (sat / 100) * Math.min(l, 1 - l);
  return [0, 8, 4].map(n => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  });
}

export function convertColor(field: ColorField, input: string): Record<ColorField, string> | null {
  const rgb = parseColor(field, input.trim());
  if (!rgb) return null;
  const [r, g, b] = rgb.map(n => n / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;
  const s = delta ? delta / (1 - Math.abs(2 * l - 1)) : 0;
  const h = delta === 0 ? 0 :
    max === r ? (g - b) / delta : max === g ? 2 + (b - r) / delta : 4 + (r - g) / delta;
  const round = (n: number) => Number(n.toFixed(2));
  return {
    HEX: '#' + rgb.map(n => n.toString(16).padStart(2, '0')).join('').toUpperCase(),
    RGB: `rgb(${rgb.join(', ')})`,
    HSL: `hsl(${round((h * 60 + 360) % 360)}, ${round(s * 100)}%, ${round(l * 100)}%)`,
  };
}
