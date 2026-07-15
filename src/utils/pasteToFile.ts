export type PastedFileLanguage = 'java' | 'javascript' | 'json' | 'markdown' | 'shell';

export interface PastedFileType {
  language: PastedFileLanguage;
  defaultName: string;
}

const PASTED_FILE_TYPES: Record<PastedFileLanguage, PastedFileType> = {
  java: { language: 'java', defaultName: 'untitled.java' },
  javascript: { language: 'javascript', defaultName: 'untitled.js' },
  json: { language: 'json', defaultName: 'untitled.json' },
  markdown: { language: 'markdown', defaultName: 'untitled.md' },
  shell: { language: 'shell', defaultName: 'untitled.sh' },
};

function isCurlCommand(text: string): boolean {
  const command = text.replace(/\\\r?\n/g, ' ').trim();
  if (!/^(?:\$\s*)?curl(?:\.exe)?\s+/i.test(command)) return false;

  return /(?:https?:\/\/[^\s'"\\]+|localhost(?::\d+)?(?:\/[^\s'"\\]*)?)/i.test(command);
}

function isJsonDocument(text: string): boolean {
  if (!text.startsWith('{') && !text.startsWith('[')) return false;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed !== null && typeof parsed === 'object';
  } catch {
    return false;
  }
}

function javaScore(text: string): number {
  let score = 0;
  if (/^\s*package\s+[a-zA-Z_$][\w$]*(?:\.[a-zA-Z_$][\w$]*)*\s*;/m.test(text)) score += 3;
  if (/^\s*import\s+(?:static\s+)?[a-zA-Z_$][\w$]*(?:\.[\w$*]+)+\s*;/m.test(text)) score += 2;
  if (/\b(?:public|protected|private|abstract|final|sealed)?\s*(?:class|interface|enum|record)\s+[A-Z_$][\w$]*/.test(text)) score += 3;
  if (/\bpublic\s+static\s+void\s+main\s*\(\s*String(?:\[\]|\.\.\.)/.test(text)) score += 3;
  if (/\b(?:String|boolean|byte|short|int|long|float|double|char)\s+[a-zA-Z_$][\w$]*(?:\s*[=;,\)])/.test(text)) score += 1;
  return score;
}

function javascriptScore(text: string): number {
  let score = 0;
  if (/^\s*(?:export\s+)?(?:const|let|var)\s+[a-zA-Z_$][\w$]*\s*=/m.test(text)) score += 2;
  if (/=>/.test(text)) score += 2;
  if (/^\s*(?:import|export)\s+(?:[^;]+?\s+from\s+)?['"][^'"]+['"]/m.test(text)) score += 3;
  if (/\brequire\s*\(\s*['"][^'"]+['"]\s*\)/.test(text)) score += 2;
  if (/\bmodule\.exports\s*=|\bexports\.[a-zA-Z_$][\w$]*\s*=/.test(text)) score += 2;
  if (/\b(?:async\s+)?function\s+[a-zA-Z_$][\w$]*\s*\(/.test(text)) score += 2;
  return score;
}

function markdownScore(text: string): number {
  let score = 0;
  if (/^#{1,6}\s+\S.+$/m.test(text)) score += 2;
  if (/^\s*```[^\n]*\n[\s\S]*\n\s*```\s*$/m.test(text)) score += 3;
  if (/^(?:\s*[-+*]\s+\S.*\n){2,}/m.test(`${text}\n`)) score += 2;
  if (/^>\s+\S.+$/m.test(text)) score += 1;
  if (/\[[^\]]+\]\((?:https?:\/\/|\.\/|\.\.\/|\/)[^)]+\)/.test(text)) score += 2;
  if (/^\s*\|.+\|\s*\n\s*\|(?:\s*:?-+:?\s*\|)+/m.test(text)) score += 3;
  return score;
}

export function detectPastedFile(rawText: string): PastedFileType | null {
  const text = rawText.trim();
  if (!text) return null;
  if (isJsonDocument(text)) return PASTED_FILE_TYPES.json;
  if (isCurlCommand(text)) return PASTED_FILE_TYPES.shell;

  const java = javaScore(text);
  const javascript = javascriptScore(text);
  if (java >= 3 && java > javascript) return PASTED_FILE_TYPES.java;
  if (javascript >= 3 && javascript > java) return PASTED_FILE_TYPES.javascript;
  if (markdownScore(text) >= 3) return PASTED_FILE_TYPES.markdown;
  return null;
}

const EDITABLE_PASTE_TARGET_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '[contenteditable=""]',
  '.cm-content',
].join(', ');

export function isEditablePasteTarget(target: EventTarget | null): boolean {
  const candidate = target as { closest?: (selector: string) => unknown } | null;
  return Boolean(candidate?.closest?.(EDITABLE_PASTE_TARGET_SELECTOR));
}
