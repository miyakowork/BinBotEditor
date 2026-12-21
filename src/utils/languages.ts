import { LanguageSupport, StreamLanguage } from '@codemirror/language';
import type { StreamParser } from '@codemirror/language';

/**
 * Wrap a legacy StreamParser mode into a CodeMirror 6 LanguageSupport.
 */
function legacy(parser: StreamParser<unknown>): LanguageSupport {
  return new LanguageSupport(StreamLanguage.define(parser));
}

/**
 * A factory that synchronously builds a fresh LanguageSupport instance.
 * Produced by the async `load()` once the grammar module has been imported.
 */
type SupportFactory = () => LanguageSupport;

const MARKDOWN_CODE_LANGUAGE_ALIASES: Record<string, string> = {
  js: 'javascript',
  jsx: 'javascript',
  node: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  c: 'cpp',
  'c++': 'cpp',
  cc: 'cpp',
  sh: 'shell',
  bash: 'shell',
  yml: 'yaml',
  kt: 'kotlin',
  rb: 'ruby',
  rs: 'rust',
  golang: 'go',
};

/** Resolve the first fenced-code info token to one of the bundled language ids. */
export function resolveMarkdownCodeLanguage(info: string): string | null {
  const name = info.trim().split(/\s+/, 1)[0]?.toLowerCase();
  if (!name) return null;
  const languageId = MARKDOWN_CODE_LANGUAGE_ALIASES[name] ?? name;
  return languages.some(
    (language) => language.id === languageId && !['markdown', 'plaintext'].includes(language.id),
  )
    ? languageId
    : null;
}

export interface LanguageConfig {
  id: string;
  name: string;
  extensions: string[];
  /**
   * Dynamically import the (potentially heavy) grammar module and return a
   * synchronous factory for building its LanguageSupport. Kept out of the
   * initial bundle so startup can preload everything explicitly with progress.
   */
  load: () => Promise<SupportFactory>;
}

export const languages: LanguageConfig[] = [
  {
    id: 'javascript',
    name: 'JavaScript',
    extensions: ['.js', '.jsx', '.mjs', '.cjs'],
    load: async () => {
      const { javascript } = await import('@codemirror/lang-javascript');
      return () => javascript({ jsx: true });
    },
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    extensions: ['.ts', '.tsx', '.mts', '.cts'],
    load: async () => {
      const { javascript } = await import('@codemirror/lang-javascript');
      return () => javascript({ jsx: true, typescript: true });
    },
  },
  {
    id: 'json',
    name: 'JSON',
    extensions: ['.json', '.jsonc'],
    load: async () => {
      const { json } = await import('@codemirror/lang-json');
      return () => json();
    },
  },
  {
    id: 'python',
    name: 'Python',
    extensions: ['.py', '.pyw', '.pyi'],
    load: async () => {
      const { python } = await import('@codemirror/lang-python');
      return () => python();
    },
  },
  {
    id: 'java',
    name: 'Java',
    extensions: ['.java'],
    load: async () => {
      const { java } = await import('@codemirror/lang-java');
      return () => java();
    },
  },
  {
    id: 'markdown',
    name: 'Markdown',
    extensions: ['.md', '.mdx', '.markdown'],
    load: async () => {
      const { markdown } = await import('@codemirror/lang-markdown');
      const { GFM } = await import('@lezer/markdown');
      // 启用 GFM 扩展，使语法树识别任务列表（- [x]）、删除线（~~）、表格等，
      // 供代码模式高亮与预览模式解析保持一致。
      return () => markdown({
        extensions: [GFM],
        codeLanguages: (info) => {
          const languageId = resolveMarkdownCodeLanguage(info);
          return languageId ? getLanguageSupport(languageId)?.language ?? null : null;
        },
      });
    },
  },
  {
    id: 'html',
    name: 'HTML',
    extensions: ['.html', '.htm', '.svg'],
    load: async () => {
      const { html } = await import('@codemirror/lang-html');
      return () => html();
    },
  },
  {
    id: 'css',
    name: 'CSS',
    extensions: ['.css'],
    load: async () => {
      const { css } = await import('@codemirror/lang-css');
      return () => css();
    },
  },
  {
    id: 'scss',
    name: 'SCSS',
    extensions: ['.scss'],
    load: async () => {
      const { css } = await import('@codemirror/lang-css');
      return () => css();
    },
  },
  {
    id: 'less',
    name: 'Less',
    extensions: ['.less'],
    load: async () => {
      const { css } = await import('@codemirror/lang-css');
      return () => css();
    },
  },
  {
    id: 'cpp',
    name: 'C/C++',
    extensions: ['.c', '.cpp', '.h', '.hpp', '.cc', '.cxx'],
    load: async () => {
      const { cpp } = await import('@codemirror/lang-cpp');
      return () => cpp();
    },
  },
  {
    id: 'rust',
    name: 'Rust',
    extensions: ['.rs'],
    load: async () => {
      const { rust } = await import('@codemirror/lang-rust');
      return () => rust();
    },
  },
  {
    id: 'php',
    name: 'PHP',
    extensions: ['.php'],
    load: async () => {
      const { php } = await import('@codemirror/lang-php');
      return () => php();
    },
  },
  {
    id: 'sql',
    name: 'SQL',
    extensions: ['.sql'],
    load: async () => {
      const { sql } = await import('@codemirror/lang-sql');
      return () => sql();
    },
  },
  {
    id: 'xml',
    name: 'XML',
    extensions: ['.xml', '.xsl', '.xsd', '.plist'],
    load: async () => {
      const { xml } = await import('@codemirror/lang-xml');
      return () => xml();
    },
  },
  {
    id: 'yaml',
    name: 'YAML',
    extensions: ['.yaml', '.yml'],
    load: async () => {
      const { yaml } = await import('@codemirror/lang-yaml');
      return () => yaml();
    },
  },
  {
    id: 'shell',
    name: 'Shell',
    extensions: ['.sh', '.bash'],
    load: async () => {
      const { shell } = await import('@codemirror/legacy-modes/mode/shell');
      return () => legacy(shell);
    },
  },
  {
    id: 'zsh',
    name: 'Zsh',
    extensions: ['.zsh'],
    load: async () => {
      const { shell } = await import('@codemirror/legacy-modes/mode/shell');
      return () => legacy(shell);
    },
  },
  {
    id: 'fish',
    name: 'Fish',
    extensions: ['.fish'],
    load: async () => {
      const { shell } = await import('@codemirror/legacy-modes/mode/shell');
      return () => legacy(shell);
    },
  },
  {
    id: 'makefile',
    name: 'Makefile',
    extensions: [],
    load: async () => {
      const { shell } = await import('@codemirror/legacy-modes/mode/shell');
      return () => legacy(shell);
    },
  },
  {
    id: 'go',
    name: 'Go',
    extensions: ['.go'],
    load: async () => {
      const { go } = await import('@codemirror/legacy-modes/mode/go');
      return () => legacy(go);
    },
  },
  {
    id: 'ruby',
    name: 'Ruby',
    extensions: ['.rb'],
    load: async () => {
      const { ruby } = await import('@codemirror/legacy-modes/mode/ruby');
      return () => legacy(ruby);
    },
  },
  {
    id: 'swift',
    name: 'Swift',
    extensions: ['.swift'],
    load: async () => {
      const { swift } = await import('@codemirror/legacy-modes/mode/swift');
      return () => legacy(swift);
    },
  },
  {
    id: 'kotlin',
    name: 'Kotlin',
    extensions: ['.kt', '.kts'],
    load: async () => {
      const { kotlin } = await import('@codemirror/legacy-modes/mode/clike');
      return () => legacy(kotlin);
    },
  },
  {
    id: 'toml',
    name: 'TOML',
    extensions: ['.toml'],
    load: async () => {
      const { toml } = await import('@codemirror/legacy-modes/mode/toml');
      return () => legacy(toml);
    },
  },
  {
    id: 'properties',
    name: 'Properties',
    extensions: ['.properties', '.ini', '.conf', '.cfg', '.env.local'],
    load: async () => {
      const { properties } = await import('@codemirror/legacy-modes/mode/properties');
      return () => legacy(properties);
    },
  },
  {
    id: 'nginx',
    name: 'Nginx',
    extensions: ['.nginx', '.nginxconf'],
    load: async () => {
      const { nginx } = await import('@codemirror/legacy-modes/mode/nginx');
      return () => legacy(nginx);
    },
  },
  {
    id: 'dockerfile',
    name: 'Dockerfile',
    extensions: ['.dockerfile'],
    load: async () => {
      const { dockerFile } = await import('@codemirror/legacy-modes/mode/dockerfile');
      return () => legacy(dockerFile);
    },
  },
  {
    id: 'diff',
    name: 'Diff',
    extensions: ['.diff', '.patch'],
    load: async () => {
      const { diff } = await import('@codemirror/legacy-modes/mode/diff');
      return () => legacy(diff);
    },
  },
  {
    id: 'plaintext',
    name: 'Plain Text',
    extensions: ['.txt', '.log', '.env'],
    // Fallback: markdown gives minimal highlighting. `getLanguageSupport`
    // returns null for plaintext, so this factory is effectively unused.
    load: async () => {
      const { markdown } = await import('@codemirror/lang-markdown');
      return () => markdown();
    },
  },
];

/**
 * Synchronous cache of ready-to-use grammar factories, populated by
 * `preloadAllLanguages`. Keyed by language id.
 */
const factoryCache = new Map<string, SupportFactory>();
const loadingCache = new Map<string, Promise<SupportFactory | null>>();

/** Load one grammar once and return a fresh support instance. */
export async function loadLanguage(languageId: string): Promise<LanguageSupport | null> {
  if (languageId === 'plaintext') return null;

  const cached = factoryCache.get(languageId);
  if (cached) return cached();

  const config = languages.find((language) => language.id === languageId);
  if (!config) return null;

  let pending = loadingCache.get(languageId);
  if (!pending) {
    pending = config.load()
      .then((factory) => {
        factoryCache.set(languageId, factory);
        return factory;
      })
      .catch(() => null)
      .finally(() => loadingCache.delete(languageId));
    loadingCache.set(languageId, pending);
  }

  const factory = await pending;
  return factory ? factory() : null;
}

/**
 * Eagerly load every language grammar up front (typically during the startup
 * boot screen) so that opening any file afterwards never triggers an extra import.
 *
 * @param onProgress Called after each grammar resolves, with the running count
 *   and the language name, so the boot screen can display real-time progress.
 */
export async function preloadAllLanguages(
  onProgress?: (loaded: number, total: number, name: string) => void
): Promise<void> {
  const total = languages.length;
  let loaded = 0;
  // Load sequentially so progress reads as a clear, ordered checklist.
  for (const lang of languages) {
    try {
      const factory = await lang.load();
      factoryCache.set(lang.id, factory);
    } catch {
      // A single grammar failing to load must not block startup.
    }
    loaded += 1;
    onProgress?.(loaded, total, lang.name);
  }
}

/**
 * Detect language from file path/extension, with optional shebang fallback.
 */
export function detectLanguage(filePath: string, content?: string): string {
  const fileName = filePath.split(/[\\/]/).pop()?.toLowerCase() || '';
  // Special filenames without extension
  if (fileName === 'dockerfile' || fileName.startsWith('dockerfile.')) return 'dockerfile';
  if (fileName === 'makefile' || fileName === 'gnumakefile') return 'makefile';

  const ext = '.' + (filePath.split('.').pop()?.toLowerCase() || '');
  for (const lang of languages) {
    if (lang.extensions.includes(ext)) {
      return lang.id;
    }
  }

  // Shebang detection: #!/bin/bash, #!/usr/bin/env python3, etc.
  if (content) {
    const firstLine = content.split('\n', 1)[0].trim();
    const shebang = detectShebang(firstLine);
    if (shebang) return shebang;
  }

  return 'plaintext';
}

/** Shebang interpreter → language id mapping. */
const SHEBANG_MAP: Record<string, string> = {
  bash: 'shell',
  sh: 'shell',
  zsh: 'zsh',
  fish: 'fish',
  ksh: 'plaintext',
  csh: 'plaintext',
  tcsh: 'plaintext',
  ash: 'plaintext',
  dash: 'plaintext',
  python: 'python',
  python2: 'python',
  python3: 'python',
  node: 'javascript',
  deno: 'typescript',
  ruby: 'ruby',
  perl: 'plaintext',
  php: 'php',
};

function detectShebang(firstLine: string): string | null {
  if (!firstLine.startsWith('#!')) return null;

  // Direct: #!/bin/bash  #!/usr/bin/zsh
  const direct = firstLine.match(/^#!\s*\S+\/([\w-]+)(?:\s|$)/);
  // Env: #!/usr/bin/env python3
  const env = firstLine.match(/^#!\s*\S+\/env\s+([\w-]+)/);

  const interpreter = (env?.[1] || direct?.[1] || '').toLowerCase();
  return SHEBANG_MAP[interpreter] || null;
}

/**
 * Get CodeMirror language support for a language id.
 *
 * Reads synchronously from the preloaded cache, so this stays a drop-in
 * replacement for the previous eager implementation. Returns null for
 * plaintext or if the grammar has not been preloaded yet.
 */
export function getLanguageSupport(languageId: string): LanguageSupport | null {
  if (languageId === 'plaintext') return null;
  const factory = factoryCache.get(languageId);
  return factory ? factory() : null;
}

/**
 * Get display name for a language id
 */
export function getLanguageName(languageId: string): string {
  const config = languages.find(l => l.id === languageId);
  return config?.name || 'Plain Text';
}
