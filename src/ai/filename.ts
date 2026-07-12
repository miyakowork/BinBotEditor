export const DEFAULT_AI_FILENAME_MAX_CHARS = 1024;
export const MIN_AI_FILENAME_MAX_CHARS = 128;
export const MAX_AI_FILENAME_MAX_CHARS = 16384;

export function clampFilenameMaxChars(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return DEFAULT_AI_FILENAME_MAX_CHARS;
  return Math.min(MAX_AI_FILENAME_MAX_CHARS, Math.max(MIN_AI_FILENAME_MAX_CHARS, Math.round(parsed)));
}

export function sampleFilenameContent(content: string, maxChars: number): string {
  return Array.from(content).slice(0, Math.max(0, Math.round(maxChars))).join('');
}

export function splitFileName(name: string) {
  const dot = name.lastIndexOf('.');
  return dot > 0
    ? { base: name.slice(0, dot), extension: name.slice(dot) }
    : { base: name, extension: '' };
}

export function normalizeGeneratedBaseName(raw: string, language: string): string | null {
  const withoutExtension = splitFileName(raw.trim()).base;
  const words = withoutExtension.replace(/[^A-Za-z0-9_-]+/g, ' ').trim().split(/[\s_-]+/).filter(Boolean);
  if (words.length === 0) return null;
  let result: string;
  if (['java', 'kotlin', 'jsx', 'tsx'].includes(language)) {
    result = words.map((word) => word[0].toUpperCase() + word.slice(1)).join('');
  } else if (language === 'python') {
    result = words.map((word) => word.toLowerCase()).join('_');
  } else {
    result = words.map((word) => word.toLowerCase()).join('-');
  }
  result = result.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
  const reserved = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
  return result && result !== '.' && result !== '..' && !reserved.test(result) ? result : null;
}

export function buildGeneratedFileName(base: string, currentName: string): string {
  return `${splitFileName(base).base}${splitFileName(currentName).extension}`;
}

export function conflictCandidate(name: string, attempt: number): string {
  const { base, extension } = splitFileName(name);
  if (attempt <= 1) return name;
  const suffix = `-${attempt}`;
  return `${base.slice(0, Math.max(0, 80 - suffix.length))}${suffix}${extension}`;
}
