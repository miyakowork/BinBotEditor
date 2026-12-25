import { visit } from 'jsonc-parser';
import { isUntitledName, withUntitledExtension } from './untitledName.ts';

export type PastedFileLanguage =
  | 'javascript'
  | 'typescript'
  | 'json'
  | 'python'
  | 'java'
  | 'markdown'
  | 'html'
  | 'css'
  | 'scss'
  | 'less'
  | 'cpp'
  | 'rust'
  | 'php'
  | 'sql'
  | 'xml'
  | 'yaml'
  | 'shell'
  | 'zsh'
  | 'fish'
  | 'makefile'
  | 'go'
  | 'ruby'
  | 'swift'
  | 'kotlin'
  | 'toml'
  | 'properties'
  | 'nginx'
  | 'dockerfile'
  | 'diff';

export interface PastedFileType {
  language: PastedFileLanguage;
  defaultName: string;
}

const PASTED_FILE_TYPES: Record<PastedFileLanguage, PastedFileType> = {
  javascript: { language: 'javascript', defaultName: 'untitled.js' },
  typescript: { language: 'typescript', defaultName: 'untitled.ts' },
  json: { language: 'json', defaultName: 'untitled.json' },
  python: { language: 'python', defaultName: 'untitled.py' },
  java: { language: 'java', defaultName: 'untitled.java' },
  markdown: { language: 'markdown', defaultName: 'untitled.md' },
  html: { language: 'html', defaultName: 'untitled.html' },
  css: { language: 'css', defaultName: 'untitled.css' },
  scss: { language: 'scss', defaultName: 'untitled.scss' },
  less: { language: 'less', defaultName: 'untitled.less' },
  cpp: { language: 'cpp', defaultName: 'untitled.c' },
  rust: { language: 'rust', defaultName: 'untitled.rs' },
  php: { language: 'php', defaultName: 'untitled.php' },
  sql: { language: 'sql', defaultName: 'untitled.sql' },
  xml: { language: 'xml', defaultName: 'untitled.xml' },
  yaml: { language: 'yaml', defaultName: 'untitled.yaml' },
  shell: { language: 'shell', defaultName: 'untitled.sh' },
  zsh: { language: 'zsh', defaultName: 'untitled.zsh' },
  fish: { language: 'fish', defaultName: 'untitled.fish' },
  makefile: { language: 'makefile', defaultName: 'untitled' },
  go: { language: 'go', defaultName: 'untitled.go' },
  ruby: { language: 'ruby', defaultName: 'untitled.rb' },
  swift: { language: 'swift', defaultName: 'untitled.swift' },
  kotlin: { language: 'kotlin', defaultName: 'untitled.kt' },
  toml: { language: 'toml', defaultName: 'untitled.toml' },
  properties: { language: 'properties', defaultName: 'untitled.properties' },
  nginx: { language: 'nginx', defaultName: 'untitled.nginx' },
  dockerfile: { language: 'dockerfile', defaultName: 'untitled.dockerfile' },
  diff: { language: 'diff', defaultName: 'untitled.diff' },
};

export function pastedFileExtension(language: PastedFileLanguage): string {
  const { defaultName } = PASTED_FILE_TYPES[language];
  return defaultName.startsWith('untitled') ? defaultName.slice('untitled'.length) : '';
}

export function pastedUntitledName(baseName: string, language: PastedFileLanguage): string {
  return withUntitledExtension(baseName, pastedFileExtension(language));
}

function isCurlCommand(text: string): boolean {
  const command = text.replace(/\\\r?\n/g, ' ').trim();
  if (!/^(?:\$\s*)?curl(?:\.exe)?\s+/i.test(command)) return false;

  return /(?:https?:\/\/[^\s'"\\]+|localhost(?::\d+)?(?:\/[^\s'"\\]*)?)/i.test(command);
}

// JSON 和 JSONC 共用语言模式，但只有严格 JSON 在新建页粘贴时自动排版。
export function inspectPastedText(rawText: string) {
  const text = rawText.trim();
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      JSON.parse(text);
      return { fileType: PASTED_FILE_TYPES.json, jsonSource: text };
    } catch {
      // Comments and trailing commas require the JSONC parser.
    }
  }
  return { fileType: detectOtherFileType(text), jsonSource: null };
}

function isJsoncDocument(text: string): boolean {
  if (!text.startsWith('{') && !text.startsWith('[')
    && !text.startsWith('//') && !text.startsWith('/*')) return false;

  // A leading comment is common to many languages. Stop at the first syntax
  // error and require a complete JSONC object or array, never just a scalar.
  let container = false;
  const begin = () => { container = true; };
  try {
    visit(text, {
      onObjectBegin: begin,
      onArrayBegin: begin,
      onError() { throw new SyntaxError(); },
    }, { allowTrailingComma: true });
    return container;
  } catch {
    return false;
  }
}

function shebangLanguage(text: string): PastedFileLanguage | null {
  const firstLine = text.split(/\r?\n/, 1)[0]?.trim() ?? '';
  if (!firstLine.startsWith('#!')) return null;
  const env = firstLine.match(/^#!\s*\S*\/env\s+(?:-\S+\s+)*([\w-]+)/);
  const direct = firstLine.match(/^#!\s*\S*\/([\w-]+)/);
  const interpreter = (env?.[1] || direct?.[1] || '').toLowerCase();
  const map: Record<string, PastedFileLanguage> = {
    bash: 'shell',
    sh: 'shell',
    dash: 'shell',
    ash: 'shell',
    ksh: 'shell',
    zsh: 'zsh',
    fish: 'fish',
    python: 'python',
    python2: 'python',
    python3: 'python',
    node: 'javascript',
    deno: 'typescript',
    bun: 'typescript',
    ruby: 'ruby',
    php: 'php',
  };
  return map[interpreter] ?? null;
}

function contentLines(text: string): string[] {
  return text.split(/\r?\n/).filter((line) => line.trim() !== '' && !/^\s*#/.test(line));
}

function diffScore(text: string): number {
  let score = 0;
  if (/^(?:diff --git |Index: )/m.test(text)) score += 3;
  if (/^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/m.test(text)) score += 3;
  if (/^---\s+\S+/m.test(text) && /^\+\+\+\s+\S+/m.test(text)) score += 3;
  const changed = text.match(/^[+-](?![+-])\s*\S/m);
  if (changed) score += 1;
  return score;
}

function dockerfileScore(text: string): number {
  let score = 0;
  if (/^\s*FROM\s+[\w./:@${}-]+(?:\s+AS\s+\w+)?\s*$/im.test(text)) score += 3;
  const instructions = text.match(
    /^(?:RUN|CMD|COPY|ADD|WORKDIR|ENV|EXPOSE|ENTRYPOINT|ARG|LABEL|USER|VOLUME|HEALTHCHECK|SHELL|STOPSIGNAL|ONBUILD)\b.*$/gim,
  ) || [];
  score += Math.min(instructions.length, 4);
  return score;
}

function makefileScore(text: string): number {
  let score = 0;
  if (/^\.PHONY\s*:/m.test(text)) score += 3;
  const targets = text.match(
    /^(?!\s)(?!\.PHONY)[A-Za-z0-9_./%$()+-]+(?:\s+[A-Za-z0-9_./%$()+-]+)*\s*:(?!=)[^\n]*$/gm,
  ) || [];
  if (targets.length > 0) score += 1;
  if (/^\t[@+-]?[A-Za-z0-9_./-]+\s*/m.test(text)) score += 2;
  if (/^(?:CC|CXX|CFLAGS|CXXFLAGS|LDFLAGS|TARGET|SRC|OBJS)\s*[:?+]?=/m.test(text)) score += 2;
  if (targets.length >= 2) score += 1;
  return score;
}

function nginxScore(text: string): number {
  let score = 0;
  if (/^\s*(?:server|http|events)\s*\{/m.test(text)) score += 2;
  if (/^\s*location\s+[~^=]?\s*[^\s{]+(?:\s+[^\s{]+)?\s*\{/m.test(text)) score += 2;
  if (
    /^\s*(?:proxy_pass|listen|server_name|root|try_files|upstream|rewrite|fastcgi_pass|return|add_header|include)\b[^;\n]*;/m.test(
      text,
    )
  ) {
    score += 2;
  }
  if (/\b(?:worker_processes|keepalive_timeout|proxy_set_header)\b/.test(text)) score += 1;
  return score;
}

function htmlScore(text: string): number {
  let score = 0;
  if (/<!doctype\s+html/i.test(text)) score += 5;
  if (/<html[\s>]/i.test(text)) score += 3;
  if (
    /<(?:head|body|div|span|p|a|img|ul|ol|li|table|form|button|input|script|style|meta|link|h[1-6]|section|header|footer|main|nav|article)\b[^>]*>/i.test(
      text,
    )
  ) {
    score += 2;
  }
  const tags = text.match(/<\/?[a-z][\w:-]*(?:\s[^<>]*)?\/?>/gi) || [];
  if (tags.length >= 2) score += 1;
  if (tags.length >= 4) score += 1;
  if (/<\/[a-z][\w:-]*>/i.test(text)) score += 1;
  return score;
}

const HTML_TAG_RE =
  /<(?:html|head|body|div|span|p|a|img|script|style|meta|link|button|input|form|ul|ol|li|table|h[1-6]|section|header|footer|main|nav|article)\b/i;

function xmlScore(text: string): number {
  if (HTML_TAG_RE.test(text)) return 0;
  const tags = text.match(/<\/?[A-Za-z_][\w:.-]*(?:\s[^<>]*)?\/?>/g) || [];
  if (tags.length === 0) return 0;
  let score = 0;
  if (/^<\?xml\b/i.test(text)) score += 3;
  if (/<\?[\w-]+\s/.test(text) || /<!\[CDATA\[/.test(text) || /<!--[\s\S]*?-->/.test(text)) score += 1;
  if (/<\/[A-Za-z_][\w:.-]*>/.test(text)) score += 2;
  if (/^<[A-Za-z_][\w:.-]*(?:\s+[^>]*)?>[\s\S]*<\/[A-Za-z_][\w:.-]*>\s*$/.test(text)) score += 2;
  if (tags.length >= 2) score += 1;
  return score;
}

const CSS_CODE_NEGATIVE = /^\s*(?:const|let|var|function|import|export|class)\b/m;
const CSS_SELECTOR_RULE =
  /(?:^|\})\s*(?:[A-Za-z][\w-]*|#[\w-]+|\.[\w-]+|\[[^\]]+\])(?:[^{};]*)\{[^{}]*[a-z-]+\s*:\s*[^;{}]+;?[^{}]*\}/m;

function cssScore(text: string): number {
  if (CSS_CODE_NEGATIVE.test(text) || /=>/.test(text)) return 0;
  let score = 0;
  if (CSS_SELECTOR_RULE.test(text)) score += 3;
  if (/^\s*[a-z-]+\s*:\s*[^;{}\n]+;\s*$/m.test(text)) score += 1;
  if ((text.match(/^\s*[a-z-]+\s*:\s*[^;{}\n]+;\s*$/gm) || []).length >= 2) score += 1;
  if (/@(?:media|import|keyframes|font-face|supports|layer)\b/.test(text)) score += 2;
  if (/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|var\(--[\w-]+\)/.test(text)) score += 1;
  if (/!important\b/.test(text)) score += 1;
  return score;
}

function scssScore(text: string): number {
  let specific = 0;
  if (/^\s*\$[\w-]+\s*:\s*[^;]+;/m.test(text)) specific += 3;
  if (/^\s*@(?:mixin|include|extend|use|forward|function|return|each|for|while|if|else)\b/m.test(text)) specific += 2;
  if (/&(?::|__|--|[-.#\[])/.test(text)) specific += 2;
  if (specific === 0) return 0;
  return specific + cssScore(text);
}

function lessScore(text: string): number {
  let specific = 0;
  if (/^\s*@[\w-]+\s*:\s*[^;{}]+;\s*$/m.test(text)) specific += 3;
  if (/@(?:import|plugin)\s*\(/.test(text) || /:extend\(/.test(text)) specific += 2;
  if (/^\s*\.[\w-]+\([^)]*\)\s*\{/m.test(text)) specific += 2;
  if (/~?["']?@\{[\w-]+\}/.test(text)) specific += 2;
  if (specific === 0) return 0;
  return specific + cssScore(text);
}

function yamlScore(text: string): number {
  const lines = contentLines(text);
  if (lines.length === 0) return 0;
  let score = 0;
  const keyValue = /^\s*[A-Za-z_][\w.-]*\s*:(?:\s+.*|\s*)$/;
  const kvLines = lines.filter((line) => keyValue.test(line));
  if (kvLines.length >= 2) score += 2;
  if (kvLines.length >= 3) score += 1;
  if (kvLines.length === 0) return 0;
  if (lines.some((line) => /^\s*-\s+\S/.test(line))) score += 1;
  if (lines.some((line) => /^\s+[A-Za-z_][\w.-]*\s*:/.test(line))) score += 1;
  if (lines.every((line) => keyValue.test(line) || /^\s*-\s+\S/.test(line)) && kvLines.length >= 2) score += 1;
  if (/[:\[{]\s*[&*!]+|^\s*[A-Za-z_][\w.-]*:\s*[|>][-+]?\s*$/m.test(text)) score += 2;
  if (/^(?:---|\.\.\.)\s*$/m.test(text)) score += 1;
  if (/^\s*(?:const|let|var|function|import|export|class)\b/m.test(text)) score -= 3;
  if (/[{};]\s*$/m.test(text)) score -= 1;
  return score;
}

function tomlScore(text: string): number {
  const lines = contentLines(text);
  if (lines.length === 0) return 0;
  const sections = text.match(/^\s*\[\[?[A-Za-z0-9_.-]+(?:\.[A-Za-z0-9_.-]+)*\]\]?\s*$/gm) || [];
  const kv = /^\s*[A-Za-z0-9_.-]+\s*=\s*(?:"(?:[^"\\]|\\.)*"|'[^']*'|true|false|\d[\d_]*(?:\.\d+)?|\[[^\]]*\]|\{[^}]*\})\s*(?:#.*)?$/;
  const kvLines = lines.filter((line) => kv.test(line));
  let score = 0;
  if (sections.length > 0) score += 2;
  if (kvLines.length > 0) score += 2;
  if (kvLines.length >= 2) score += 1;
  if (sections.length > 0 && kvLines.length > 0) score += 1;
  if (/^\s*\[\[.*\]\]\s*$/m.test(text)) score += 1;
  return score;
}

function propertiesScore(text: string): number {
  const lines = contentLines(text);
  if (lines.length === 0) return 0;
  const sections = lines.filter((line) => /^\s*\[[^\]]+\]\s*$/.test(line));
  const assignmentLines = lines.filter((line) => !/^\s*\[[^\]]+\]\s*$/.test(line));
  if (assignmentLines.length === 0) return 0;
  const equals = /^\s*([A-Za-z_][\w.-]*)\s*=\s*[^={};]*$/;
  const equalsLines = assignmentLines.filter((line) => equals.test(line));
  const colonLines = assignmentLines.filter((line) => /^\s*[A-Za-z_][\w.-]*\s*:\s*\S/.test(line));
  let score = 0;
  if (equalsLines.length >= 2) score += 3;
  if (equalsLines.length >= 2 && equalsLines.length === assignmentLines.length) score += 1;
  if (colonLines.length >= 2 && equalsLines.length === 0) score += 1;
  if (sections.length > 0) score += 2;
  if (equalsLines.some((line) => /^\s*[A-Z][A-Z0-9_]*\s*=/.test(line))) score += 1;
  if (equalsLines.some((line) => /^\s*[\w-]+[._][\w.-]*\s*=/.test(line))) score += 1;
  if (/^\s*[#!].*$/m.test(text)) score += 1;
  if (equalsLines.length < 2 && sections.length === 0) return 0;
  return score;
}

const SQL_STATEMENT =
  /^\s*(?:SELECT\b|INSERT\s+INTO\b|UPDATE\s+[`"'\w.]+\s+SET\b|DELETE\s+FROM\b|CREATE\s+(?:OR\s+REPLACE\s+)?(?:TABLE|VIEW|INDEX|DATABASE|SCHEMA)\b|ALTER\s+TABLE\b|DROP\s+(?:TABLE|VIEW|INDEX|DATABASE)\b|WITH\s+\w+\s+AS\s*\()/im;
const SQL_SELECT_SHAPE =
  /\bSELECT\s+(?:DISTINCT\s+)?(?:\*|(?:[`"']?[\w.]+[`"']?)(?:\s*,\s*[`"']?[\w.]+[`"']?)*)\s+FROM\s+[`"']?[\w.]+/i;

function sqlScore(text: string): number {
  if (!SQL_STATEMENT.test(text)) return 0;
  let score = 2;
  if (SQL_SELECT_SHAPE.test(text)) score += 3;
  if (/\b(?:INSERT\s+INTO|UPDATE\s+\S+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE|DROP\s+TABLE)\b/i.test(text)) {
    score += 2;
  }
  if (/\b(?:WHERE|JOIN|GROUP\s+BY|ORDER\s+BY|HAVING|LIMIT|VALUES|PRIMARY\s+KEY|FOREIGN\s+KEY|NOT\s+NULL)\b/i.test(text)) {
    score += 2;
  }
  if (/;\s*(?:\r?\n|$)/.test(text) || /;\s*$/.test(text.trim())) score += 1;
  return score;
}

function javaScore(text: string): number {
  let score = 0;
  if (/^\s*package\s+[a-zA-Z_$][\w$]*(?:\.[a-zA-Z_$][\w$]*)*\s*;/m.test(text)) score += 3;
  if (/^\s*import\s+(?:static\s+)?[a-zA-Z_$][\w$]*(?:\.[\w$*]+)+\s*;/m.test(text)) score += 2;
  if (/\b(?:public|protected|private|abstract|final|sealed)?\s*(?:class|interface|enum|record)\s+[A-Z_$][\w$]*/.test(text)) score += 3;
  if (/\bpublic\s+static\s+void\s+main\s*\(\s*String(?:\[\]|\.\.\.)/.test(text)) score += 3;
  if (/\b(?:String|boolean|byte|short|int|long|float|double|char)\s+[a-zA-Z_$][\w$]*(?:\s*[=;,\)])/.test(text)) score += 1;
  if (/\bSystem\.out\.print(?:ln)?\s*\(/.test(text)) score += 1;
  return score;
}

function typescriptScore(text: string): number {
  const type = '(?:string|number|boolean|void|unknown|never|any|object|symbol|bigint|Promise<[^>\\n]+>|Record<[^>\\n]+>|Array<[^>\\n]+>|[A-Z][\\w$]*(?:<[^>\\n]+>)?)(?:\\[\\])?';
  let score = 0;
  if (/^\s*(?:export\s+)?interface\s+[A-Za-z_$][\w$]*/m.test(text)) score += 3;
  if (/^\s*(?:export\s+)?type\s+[A-Za-z_$][\w$]*\s*(?:<[^>\n]+>)?\s*=/m.test(text)) score += 3;
  if (/^\s*(?:export\s+)?(?:declare\s+)?(?:namespace|enum)\s+[A-Za-z_$][\w$]*/m.test(text)) score += 2;
  if (/\b(?:public|private|protected)\s+(?:readonly\s+)?[a-zA-Z_$][\w$]*\s*[?!]?\s*:\s*[\w<>\[\]|&?, ]+[;,)]/.test(text)) score += 2;
  if (/\b(?:readonly|abstract|declare)\s+/.test(text) || /\bimplements\s+[A-Z]/.test(text)) score += 1;
  if (new RegExp(`\\b(?:const|let|var)\\s+[A-Za-z_$][\\w$]*\\s*:\\s*${type}`).test(text)) score += 3;
  const paramTypes = text.match(new RegExp(`\\([^()\\n]*[A-Za-z_$][\\w$]*\\s*\\??\\s*:\\s*${type}[^()\\n]*\\)`, 'g')) || [];
  if (paramTypes.length > 0) score += 2 + Math.min(paramTypes.length - 1, 2);
  if (new RegExp(`\\)\\s*:\\s*${type}\\s*(?:=>|\\{)`).test(text)) score += 2;
  if (new RegExp(`\\bas\\s+${type}\\b`).test(text)) score += 1;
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
  if (/\bconsole\.(?:log|error|warn)\s*\(/.test(text)) score += 1;
  return score;
}

function pythonScore(text: string): number {
  let score = 0;
  if (/^\s*(?:async\s+)?def\s+[A-Za-z_]\w*\s*\([^)]*\)\s*(?:->[^:]+)?\s*:/m.test(text)) score += 3;
  if (/^\s*class\s+[A-Za-z_]\w*(?:\([^)]*\))?\s*:/m.test(text)) score += 2;
  if (/^\s*if\s+__name__\s*==\s*['"]__main__['"]\s*:/m.test(text)) score += 4;
  if (/^\s*(?:from\s+[A-Za-z_][\w.]*\s+import\s+|import\s+[A-Za-z_][\w.]*(?:\s+as\s+\w+)?\s*$)/m.test(text)) score += 2;
  if (/^\s*(?:elif|except|finally)\b[^\n]*:\s*$/m.test(text)) score += 2;
  if (/^\s*@[A-Za-z_][\w.]*(?:\([^)]*\))?\s*$/m.test(text)) score += 1;
  if (/\bprint\s*\(/.test(text)) score += 1;
  if (/\b(?:None|True|False)\b/.test(text)) score += 1;
  return score;
}

function rubyScore(text: string): number {
  let score = 0;
  if (/^\s*def\s+[A-Za-z_]\w*[?!]?(?:\([^)]*\)|\s+[^\n:]+)?\s*$/m.test(text)) score += 2;
  if (/^\s*end\s*$/m.test(text)) score += 1;
  if (/^\s*(?:class|module)\s+[A-Z]\w*(?:\s*<\s*[A-Z]\w*)?\s*$/m.test(text)) score += 2;
  if (/\bputs\s+/.test(text)) score += 2;
  if (/\b(?:require|require_relative)\s+['"]/.test(text)) score += 2;
  if (/\battr_(?:accessor|reader|writer)\b/.test(text)) score += 2;
  if (/\bdo\s*\|[^|]*\|/.test(text)) score += 2;
  if (/^\s*@[a-z_]\w*\s*=/.test(text)) score += 1;
  if (/\belsif\b/.test(text)) score += 2;
  return score;
}

function phpScore(text: string): number {
  let score = 0;
  if (/<\?php\b/i.test(text) || /<\?=/.test(text)) score += 5;
  if (/\$[A-Za-z_]\w*\s*=/.test(text)) score += 1;
  if (/^\s*(?:public\s+|private\s+|protected\s+|static\s+)*function\s+[A-Za-z_]\w*\s*\(\s*\$/m.test(text)) score += 2;
  if (/\becho\s+/.test(text)) score += 1;
  if (/->\w+\s*\(/.test(text)) score += 1;
  if (/^\s*(?:namespace|use)\s+\\?[A-Za-z][\w\\]*\s*;/m.test(text)) score += 1;
  return score;
}

function cppScore(text: string): number {
  let score = 0;
  if (/^\s*#include\s*[<"][^>"]+[>"]/m.test(text)) score += 3;
  if (/\bint\s+main\s*\(/.test(text)) score += 3;
  if (/\bstd::\w+/.test(text)) score += 2;
  if (/^\s*using\s+namespace\s+\w+\s*;/m.test(text)) score += 3;
  if (/\b(?:printf|scanf|malloc|free)\s*\(/.test(text)) score += 1;
  if (/\b(?:cout|cin)\s*<</.test(text)) score += 2;
  if (/^\s*#define\s+\w+/m.test(text)) score += 2;
  if (/\btemplate\s*</.test(text)) score += 2;
  if (/^\s*(?:public|private|protected)\s*:\s*$/m.test(text)) score += 2;
  if (/\b(?:int|void|char|float|double|bool|long|unsigned)\s+\w+\s*\([^;]*\)\s*\{/.test(text)) score += 1;
  return score;
}

function kotlinScore(text: string): number {
  let score = 0;
  if (/^\s*(?:(?:private|public|internal|override|suspend|inline|operator)\s+)*fun\s+(?:<[^>]+>\s*)?[A-Za-z_]\w*\s*\(/m.test(text)) score += 3;
  if (/^\s*(?:val|var)\s+[A-Za-z_]\w*\s*(?::\s*[A-Za-z_][\w<>?]*)?\s*=/m.test(text)) score += 1;
  if (/\bdata\s+class\b/.test(text)) score += 3;
  if (/\bsealed\s+(?:class|interface)\b|\benum\s+class\b/.test(text)) score += 2;
  if (/\bprintln\s*\(/.test(text)) score += 1;
  if (/\bwhen\s*\(/.test(text)) score += 1;
  if (/:\s*(?:String|Int|Long|Boolean|Double|Float|Unit|Any|List<[^>]+>)\b/.test(text)) score += 2;
  if (/\?\.|\?:/.test(text)) score += 1;
  if (/^\s*package\s+[\w.]+\s*$/m.test(text)) score += 1;
  if (/^\s*import\s+[\w.]+\s*$/m.test(text)) score += 1;
  return score;
}

function swiftScore(text: string): number {
  let score = 0;
  if (/^\s*import\s+(?:Foundation|UIKit|SwiftUI|AppKit|Combine|CoreData|MapKit|WatchKit|AVFoundation)\b/m.test(text)) score += 3;
  if (/^\s*import\s+[A-Z]\w*\s*$/m.test(text)) score += 2;
  if (/^\s*(?:@\w+\s+)*(?:public\s+|private\s+|internal\s+|fileprivate\s+|open\s+|static\s+|final\s+|override\s+|mutating\s+)*func\s+[A-Za-z_]\w*\s*\([^)]*\)\s*(?:async\s+)?(?:throws\s+)?(?:->\s*[^{\n]+)?\{/m.test(text)) score += 3;
  if (/\b(?:struct|class|enum|protocol|extension)\s+[A-Z]\w*(?:\s*:[^{]+)?\s*\{/.test(text)) score += 1;
  if (/^\s*(?:let|var)\s+[A-Za-z_]\w*\s*(?::\s*[A-Z][\w<>\[\]?]*)?\s*=/m.test(text)) score += 1;
  if (/^\s*(?:let|var)\s+[A-Za-z_]\w*\s*:\s*[A-Z][\w<>\[\]?]*\s*$/m.test(text)) score += 1;
  if (/\bguard\s+let\b|\bif\s+let\b/.test(text)) score += 2;
  if (/@(?:main|State|Published|ObservableObject|objc)\b/.test(text)) score += 1;
  if (/\\\([^)]+\)/.test(text)) score += 1;
  return score;
}

function goScore(text: string): number {
  let score = 0;
  if (/^\s*package\s+[a-z_]\w*\s*$/m.test(text)) score += 2;
  if (/^\s*func\s+(?:\([^)]+\)\s*)?[A-Za-z_]\w*\s*\([^)]*\)\s*(?:\([^)]*\)|[\w.*\[\]]+)?\s*\{/m.test(text)) score += 3;
  if (/\bfmt\.\w+\s*\(/.test(text)) score += 2;
  if (/:=/.test(text)) score += 2;
  if (/\bif\s+err\s*!=\s*nil\b/.test(text)) score += 2;
  if (/\btype\s+\w+\s+(?:struct|interface)\s*\{/.test(text)) score += 2;
  if (/^\s*import\s+(?:\(|")/m.test(text)) score += 1;
  if (/\b(?:go\s+func|defer|chan)\b/.test(text)) score += 2;
  if (/\[\][A-Za-z]|\bmap\[/.test(text)) score += 1;
  return score;
}

function rustScore(text: string): number {
  let score = 0;
  if (/^\s*fn\s+[a-z_]\w*\s*\(/m.test(text)) score += 3;
  if (/\blet\s+mut\b/.test(text)) score += 2;
  if (/\b(?:println|format|vec|matches|assert_eq)!\s*[\(\[]/.test(text)) score += 3;
  if (/^\s*use\s+(?:std|crate|self|super|[A-Za-z_]\w*)::/m.test(text)) score += 2;
  if (/\bimpl(?:<[^>]+>)?\s+\w+\s+for\s+\w+/.test(text)) score += 2;
  if (/^\s*(?:pub\s+)?(?:struct|enum|trait)\s+[A-Z]\w*/m.test(text)) score += 1;
  if (/&(?:mut\s+)?str\b|\bString\b|\bVec<|\bOption<|\bResult</.test(text)) score += 1;
  if (/\b(?:match|Some|None|Ok|Err)\b/.test(text)) score += 1;
  if (/#\[derive\(/.test(text)) score += 2;
  if (/->\s*(?:i8|i16|i32|i64|u8|u16|u32|u64|usize|isize|f32|f64|bool|String)\b/.test(text)) score += 1;
  return score;
}

function shellScore(text: string): number {
  const lines = contentLines(text);
  if (lines.length === 0) return 0;
  const command = /^(?:\$\s+)?(?:sudo\s+)?(?:git|npm|pnpm|yarn|npx|node|python3?|pip3?|docker|kubectl|cd|ls|mkdir|rm|cp|mv|echo|export|chmod|chown|brew|apt-get|apt|yum|dnf|pacman|systemctl|service|curl|wget|ssh|scp|tar|unzip|cat|grep|sed|awk|find|xargs|source|set|alias|gcc|g\+\+|make|cargo|go\s+run)\b/;
  const commandLines = lines.filter((line) => command.test(line.trim()));
  let score = 0;
  if (commandLines.length > 0) score += Math.min(commandLines.length, 3);
  if (/^\s*export\s+[A-Za-z_]\w*=/m.test(text)) score += 2;
  if (/\|\s*(?:grep|awk|sed|sort|uniq|head|tail|xargs|tee|wc|less|more)\b/.test(text)) score += 2;
  if (/(?:^|\s)(?:>>?|<)\s*[\w./"'~-]/.test(text)) score += 1;
  if (/\$\([^)]+\)|\$\{[^}]+\}|\$[A-Za-z_]\w*/m.test(text)) score += 1;
  if (/^\s*[A-Za-z_]\w*=(?:"[^"\n]*"|'[^'\n]*'|[^\s;]*)\s*$/m.test(text)) score += 1;
  return score;
}

function fishScore(text: string): number {
  let score = 0;
  if (/^\s*set\s+-[lgUx]\s+\w+/m.test(text)) score += 3;
  if (/^\s*function\s+[A-Za-z_]\w*(?:\s+-[a-zA-Z]+(?:\s+\S+)*)?\s*$/m.test(text) && /^\s*end\s*$/m.test(text)) score += 2;
  if (/\bstring\s+(?:match|replace|split|join|length)\b/.test(text)) score += 2;
  return score;
}

function zshScore(text: string): number {
  let score = 0;
  if (/^\s*setopt\s+\w+/m.test(text)) score += 3;
  if (/^\s*autoload\s+(?:-U\s+)?\w+/m.test(text)) score += 2;
  if (/^\s*(?:zmodload|bindkey|compdef)\b/m.test(text)) score += 2;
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
  return inspectPastedText(rawText).fileType;
}

function detectOtherFileType(text: string): PastedFileType | null {
  if (!text) return null;

  const shebang = shebangLanguage(text);
  if (shebang) return PASTED_FILE_TYPES[shebang];

  if (isJsoncDocument(text)) return PASTED_FILE_TYPES.json;
  if (isCurlCommand(text)) return PASTED_FILE_TYPES.shell;
  if (/^<\?php\b/i.test(text) || /^<\?=/.test(text)) return PASTED_FILE_TYPES.php;
  if (/^<!doctype\s+html\b/i.test(text) || /^<html[\s>]/i.test(text)) return PASTED_FILE_TYPES.html;
  if (/^<\?xml\b/i.test(text)) return PASTED_FILE_TYPES.xml;

  const sample = text.length > 200000 ? text.slice(0, 200000) : text;
  const candidates: Array<{ language: PastedFileLanguage; score: number; min: number }> = [
    { language: 'diff', score: diffScore(sample), min: 4 },
    { language: 'dockerfile', score: dockerfileScore(sample), min: 4 },
    { language: 'makefile', score: makefileScore(sample), min: 3 },
    { language: 'nginx', score: nginxScore(sample), min: 4 },
    { language: 'html', score: htmlScore(sample), min: 4 },
    { language: 'xml', score: xmlScore(sample), min: 4 },
    { language: 'scss', score: scssScore(sample), min: 3 },
    { language: 'less', score: lessScore(sample), min: 3 },
    { language: 'css', score: cssScore(sample), min: 4 },
    { language: 'yaml', score: yamlScore(sample), min: 4 },
    { language: 'toml', score: tomlScore(sample), min: 4 },
    { language: 'properties', score: propertiesScore(sample), min: 5 },
    { language: 'sql', score: sqlScore(sample), min: 5 },
    { language: 'markdown', score: markdownScore(sample), min: 3 },
    { language: 'rust', score: rustScore(sample), min: 4 },
    { language: 'go', score: goScore(sample), min: 4 },
    { language: 'swift', score: swiftScore(sample), min: 4 },
    { language: 'kotlin', score: kotlinScore(sample), min: 4 },
    { language: 'java', score: javaScore(sample), min: 3 },
    { language: 'python', score: pythonScore(sample), min: 3 },
    { language: 'ruby', score: rubyScore(sample), min: 3 },
    { language: 'php', score: phpScore(sample), min: 4 },
    { language: 'cpp', score: cppScore(sample), min: 4 },
    { language: 'typescript', score: typescriptScore(sample), min: 3 },
    { language: 'javascript', score: javascriptScore(sample), min: 3 },
    { language: 'zsh', score: zshScore(sample), min: 3 },
    { language: 'fish', score: fishScore(sample), min: 3 },
    { language: 'shell', score: shellScore(sample), min: 3 },
  ];

  let best: { language: PastedFileLanguage; score: number } | null = null;
  for (const candidate of candidates) {
    if (candidate.score < candidate.min) continue;
    if (!best || candidate.score > best.score) best = candidate;
  }
  return best ? PASTED_FILE_TYPES[best.language] : null;
}

export interface BlankUntitledTabSnapshot {
  path: string | null;
  name: string;
  language: string;
}

export interface BlankUntitledPastePlan {
  language: PastedFileLanguage;
  name: string;
}

/**
 * Decide whether a paste into an empty, unsaved untitled tab should switch its
 * language and update the filename extension.
 */
export function planBlankUntitledPaste(
  tab: BlankUntitledTabSnapshot,
  previousText: string,
  nextText: string,
): BlankUntitledPastePlan | null {
  if (tab.path !== null) return null;
  if (tab.language !== 'plaintext') return null;
  if (!isUntitledName(tab.name)) return null;
  if (previousText.trim() !== '') return null;
  if (nextText.trim() === '') return null;

  const detected = detectPastedFile(nextText);
  if (!detected) return null;
  return {
    language: detected.language,
    name: pastedUntitledName(tab.name, detected.language),
  };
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
