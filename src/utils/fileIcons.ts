import { createElement } from 'react';
import type { ComponentType } from 'react';
import { File, FileText, SlidersHorizontal } from 'lucide-react';
import { BRAND_ICON_PATHS, type BrandIconKey } from './brandIconPaths.ts';

export interface FileIconProps {
  className?: string;
  size?: number;
}

export type FileIconComponent = ComponentType<FileIconProps>;

export interface FileIconConfig {
  Icon: FileIconComponent;
  /** 语言品牌色（hex），仅用于主题说明 / 测试；图标内部已应用该颜色。 */
  color: string;
}

type IconKey = BrandIconKey | 'diff' | 'properties' | 'plaintext' | 'file';

function createPathIcon(path: string, color: string, name: string): FileIconComponent {
  const Icon = ({ className, size = 16 }: FileIconProps) => createElement(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      className,
      style: { color },
      'data-file-icon': name,
      'aria-hidden': 'true',
      focusable: 'false',
    },
    createElement('path', { fill: 'currentColor', d: path }),
  );
  Icon.displayName = `FileIcon(${name})`;
  return Icon;
}

function createLucideIcon(Lucide: typeof File, color: string, name: string): FileIconComponent {
  const Icon = ({ className, size = 16 }: FileIconProps) => createElement(Lucide, {
    size,
    className,
    style: { color },
    'data-file-icon': name,
    'aria-hidden': 'true',
  } as Record<string, unknown>);
  Icon.displayName = `FileIcon(${name})`;
  return Icon;
}

const DiffIcon: FileIconComponent = ({ className, size = 16 }: FileIconProps) => createElement(
  'svg',
  {
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    className,
    'data-file-icon': 'diff',
    'aria-hidden': 'true',
    focusable: 'false',
  },
  createElement('path', { fill: '#3FB950', d: 'M3 11h9v2H3zM6.5 7.5h2v9h-2z' }),
  createElement('path', { fill: '#F85149', d: 'M14 11h7v2h-7z' }),
);
DiffIcon.displayName = 'FileIcon(diff)';

const BRAND_COLORS: Record<BrandIconKey, string> = {
  javascript: '#F7DF1E',
  typescript: '#3178C6',
  json: '#F7A41D',
  python: '#4B8BBE',
  java: '#E76F00',
  markdown: '#519ABA',
  html: '#E34F26',
  css: '#2965F1',
  scss: '#CC6699',
  less: '#5B7BD5',
  cpp: '#4C8FD6',
  rust: '#CE422B',
  php: '#777BB4',
  sql: '#2BB3C0',
  xml: '#E37933',
  yaml: '#CB171E',
  shell: '#4EAA25',
  zsh: '#F15A24',
  fish: '#34C534',
  makefile: '#8E5BD9',
  go: '#00ADD8',
  ruby: '#CC342D',
  swift: '#F05138',
  kotlin: '#7F52FF',
  toml: '#C05621',
  nginx: '#009639',
  dockerfile: '#2496ED',
  env: '#ECD53F',
};

function brandIcon(key: BrandIconKey): FileIconConfig {
  const color = BRAND_COLORS[key];
  return { Icon: createPathIcon(BRAND_ICON_PATHS[key], color, key), color };
}

const ICONS: Record<IconKey, FileIconConfig> = {
  javascript: brandIcon('javascript'),
  typescript: brandIcon('typescript'),
  json: brandIcon('json'),
  python: brandIcon('python'),
  java: brandIcon('java'),
  markdown: brandIcon('markdown'),
  html: brandIcon('html'),
  css: brandIcon('css'),
  scss: brandIcon('scss'),
  less: brandIcon('less'),
  cpp: brandIcon('cpp'),
  rust: brandIcon('rust'),
  php: brandIcon('php'),
  sql: brandIcon('sql'),
  xml: brandIcon('xml'),
  yaml: brandIcon('yaml'),
  shell: brandIcon('shell'),
  zsh: brandIcon('zsh'),
  fish: brandIcon('fish'),
  makefile: brandIcon('makefile'),
  go: brandIcon('go'),
  ruby: brandIcon('ruby'),
  swift: brandIcon('swift'),
  kotlin: brandIcon('kotlin'),
  toml: brandIcon('toml'),
  nginx: brandIcon('nginx'),
  dockerfile: brandIcon('dockerfile'),
  env: brandIcon('env'),
  diff: { Icon: DiffIcon, color: '#3FB950' },
  properties: { Icon: createLucideIcon(SlidersHorizontal, '#D29922', 'properties'), color: '#D29922' },
  plaintext: { Icon: createLucideIcon(FileText, '#9BA1AB', 'plaintext'), color: '#9BA1AB' },
  file: { Icon: createLucideIcon(File, '#8B949E', 'file'), color: '#8B949E' },
};

const LANGUAGE_ICONS: Record<string, IconKey> = {
  javascript: 'javascript',
  typescript: 'typescript',
  json: 'json',
  python: 'python',
  java: 'java',
  markdown: 'markdown',
  html: 'html',
  css: 'css',
  scss: 'scss',
  less: 'less',
  cpp: 'cpp',
  rust: 'rust',
  php: 'php',
  sql: 'sql',
  xml: 'xml',
  yaml: 'yaml',
  shell: 'shell',
  zsh: 'zsh',
  fish: 'fish',
  makefile: 'makefile',
  go: 'go',
  ruby: 'ruby',
  swift: 'swift',
  kotlin: 'kotlin',
  toml: 'toml',
  properties: 'properties',
  nginx: 'nginx',
  dockerfile: 'dockerfile',
  diff: 'diff',
  plaintext: 'plaintext',
};

const EXTENSION_ICONS: Record<string, IconKey> = {
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  mts: 'typescript',
  cts: 'typescript',
  json: 'json',
  jsonc: 'json',
  json5: 'json',
  py: 'python',
  pyw: 'python',
  pyi: 'python',
  java: 'java',
  md: 'markdown',
  mdx: 'markdown',
  markdown: 'markdown',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  less: 'less',
  c: 'cpp',
  cpp: 'cpp',
  h: 'cpp',
  hpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  rs: 'rust',
  php: 'php',
  sql: 'sql',
  xml: 'xml',
  xsl: 'xml',
  xsd: 'xml',
  plist: 'xml',
  svg: 'xml',
  yaml: 'yaml',
  yml: 'yaml',
  sh: 'shell',
  bash: 'shell',
  zsh: 'zsh',
  fish: 'fish',
  mk: 'makefile',
  go: 'go',
  rb: 'ruby',
  swift: 'swift',
  kt: 'kotlin',
  kts: 'kotlin',
  toml: 'toml',
  properties: 'properties',
  ini: 'properties',
  conf: 'properties',
  cfg: 'properties',
  env: 'env',
  nginx: 'nginx',
  nginxconf: 'nginx',
  dockerfile: 'dockerfile',
  diff: 'diff',
  patch: 'diff',
  txt: 'plaintext',
  log: 'plaintext',
};

function iconKeyForFile(fileName: string): IconKey | null {
  const lower = fileName.toLowerCase();
  if (lower === 'makefile' || lower === 'gnumakefile' || lower === 'cmakelists.txt') return 'makefile';
  if (lower === 'dockerfile' || lower.startsWith('dockerfile.')) return 'dockerfile';
  if (lower === 'nginx.conf') return 'nginx';
  if (lower === '.env' || lower.startsWith('.env.')) return 'env';

  const dot = lower.lastIndexOf('.');
  if (dot < 0) return null;
  const ext = lower.slice(dot + 1);
  return EXTENSION_ICONS[ext] ?? null;
}

/** 根据语言 id 返回对应的品牌色图标（用于语言选择弹窗与状态栏）。 */
export function getLanguageIcon(langId: string): FileIconConfig {
  const key = LANGUAGE_ICONS[langId];
  return (key ? ICONS[key] : undefined) ?? ICONS.file;
}

/** 根据文件名（扩展名 / 特殊文件名）返回对应的品牌色文件类型图标。 */
export function getFileIcon(fileName: string): FileIconConfig {
  const key = iconKeyForFile(fileName);
  return (key ? ICONS[key] : undefined) ?? ICONS.file;
}
