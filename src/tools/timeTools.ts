export type ToolResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export type DateTimePreset = 'local-date-time' | 'iso' | 'date' | 'time';
export type TimeShortcut =
  | 'today-start'
  | 'today-end'
  | 'yesterday-start'
  | 'yesterday-end'
  | 'week-start'
  | 'week-end'
  | 'month-start'
  | 'month-end';

export interface ParsedTimestamp {
  unit: 'seconds' | 'milliseconds';
  milliseconds: number;
  local: string;
  iso: string;
}

export interface ConvertedTime {
  source: 'Unix 秒' | 'Unix 毫秒' | '本地日期时间' | 'ISO 8601';
  unixSeconds: string;
  unixMilliseconds: string;
  local: string;
  iso: string;
  date: string;
  time: string;
}

const MILLISECOND_THRESHOLD = 100_000_000_000;
const INTEGER_PATTERN = /^-?\d+$/;
const LOCAL_DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/;
const ISO_DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/;

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

function formatLocalParts(date: Date) {
  const year = pad(date.getFullYear(), 4);
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hour = pad(date.getHours());
  const minute = pad(date.getMinutes());
  const second = pad(date.getSeconds());
  return {
    date: `${year}-${month}-${day}`,
    time: `${hour}:${minute}:${second}`,
    dateTime: `${year}-${month}-${day} ${hour}:${minute}:${second}`,
  };
}

function validDate(milliseconds: number): Date | null {
  if (!Number.isFinite(milliseconds)) return null;
  const date = new Date(milliseconds);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function getTimeShortcutValue(shortcut: TimeShortcut, now = new Date()): string {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const mondayOffset = (now.getDay() + 6) % 7;
  let date: Date;

  switch (shortcut) {
    case 'today-start':
      date = new Date(year, month, day, 0, 0, 0, 0);
      break;
    case 'today-end':
      date = new Date(year, month, day, 23, 59, 59, 999);
      break;
    case 'yesterday-start':
      date = new Date(year, month, day - 1, 0, 0, 0, 0);
      break;
    case 'yesterday-end':
      date = new Date(year, month, day - 1, 23, 59, 59, 999);
      break;
    case 'week-start':
      date = new Date(year, month, day - mondayOffset, 0, 0, 0, 0);
      break;
    case 'week-end':
      date = new Date(year, month, day - mondayOffset + 6, 23, 59, 59, 999);
      break;
    case 'month-start':
      date = new Date(year, month, 1, 0, 0, 0, 0);
      break;
    case 'month-end':
      date = new Date(year, month + 1, 0, 23, 59, 59, 999);
      break;
  }

  return formatLocalParts(date).dateTime;
}

export function parseTimestamp(input: string): ToolResult<ParsedTimestamp> {
  const normalized = input.trim();
  if (!normalized) return { ok: false, error: '请输入 Unix 时间戳。' };
  if (!INTEGER_PATTERN.test(normalized)) {
    return { ok: false, error: '时间戳必须是整数。' };
  }

  const numeric = Number(normalized);
  if (!Number.isSafeInteger(numeric)) {
    return { ok: false, error: '时间戳超出安全整数范围。' };
  }

  const unit = Math.abs(numeric) < MILLISECOND_THRESHOLD ? 'seconds' : 'milliseconds';
  const milliseconds = unit === 'seconds' ? numeric * 1000 : numeric;
  const date = validDate(milliseconds);
  if (!date) return { ok: false, error: '时间戳超出可表示的日期范围。' };

  return {
    ok: true,
    value: {
      unit,
      milliseconds,
      local: formatLocalParts(date).dateTime,
      iso: date.toISOString(),
    },
  };
}

function parseStrictLocalDateTime(input: string): Date | null {
  const match = LOCAL_DATE_TIME_PATTERN.exec(input);
  if (!match) return null;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const date = new Date(year, month - 1, day, hour, minute, second, 0);
  if (
    date.getFullYear() !== year
    || date.getMonth() !== month - 1
    || date.getDate() !== day
    || date.getHours() !== hour
    || date.getMinutes() !== minute
    || date.getSeconds() !== second
  ) return null;
  return date;
}

function parseDateTimeInput(input: string): ToolResult<Date> {
  const normalized = input.trim();
  if (!normalized) return { ok: false, error: '请输入需要格式化的时间。' };

  if (INTEGER_PATTERN.test(normalized)) {
    const timestamp = parseTimestamp(normalized);
    if (!timestamp.ok) return timestamp;
    return { ok: true, value: new Date(timestamp.value.milliseconds) };
  }

  const local = parseStrictLocalDateTime(normalized);
  if (local) return { ok: true, value: local };

  if (ISO_DATE_TIME_PATTERN.test(normalized)) {
    const milliseconds = Date.parse(normalized);
    const isoDate = validDate(milliseconds);
    if (isoDate) return { ok: true, value: isoDate };
  }

  return {
    ok: false,
    error: '请输入 Unix 时间戳、ISO 时间或 YYYY-MM-DD HH:mm:ss。',
  };
}

export function formatDateTime(input: string, preset: DateTimePreset): ToolResult<string> {
  const parsed = parseDateTimeInput(input);
  if (!parsed.ok) return parsed;

  const parts = formatLocalParts(parsed.value);
  switch (preset) {
    case 'iso':
      return { ok: true, value: parsed.value.toISOString() };
    case 'date':
      return { ok: true, value: parts.date };
    case 'time':
      return { ok: true, value: parts.time };
    case 'local-date-time':
      return { ok: true, value: parts.dateTime };
  }
}

export function convertTime(input: string): ToolResult<ConvertedTime> {
  const normalized = input.trim();
  const parsed = parseDateTimeInput(normalized);
  if (!parsed.ok) return parsed;

  const milliseconds = parsed.value.getTime();
  const parts = formatLocalParts(parsed.value);
  let source: ConvertedTime['source'];
  if (INTEGER_PATTERN.test(normalized)) {
    const timestamp = parseTimestamp(normalized);
    if (!timestamp.ok) return timestamp;
    source = timestamp.value.unit === 'seconds' ? 'Unix 秒' : 'Unix 毫秒';
  } else {
    source = LOCAL_DATE_TIME_PATTERN.test(normalized) ? '本地日期时间' : 'ISO 8601';
  }

  return {
    ok: true,
    value: {
      source,
      unixSeconds: String(Math.floor(milliseconds / 1000)),
      unixMilliseconds: String(milliseconds),
      local: parts.dateTime,
      iso: parsed.value.toISOString(),
      date: parts.date,
      time: parts.time,
    },
  };
}
