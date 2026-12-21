/**
 * BinBot Editor 统一设计令牌 —— A′ 石墨绿（见 DESIGN.md）。
 *
 * 唯一颜色 / 效果 / 动效来源：启动时写入 :root CSS 变量，
 * tailwind.config.js 与 src/index.css 只消费这些变量。
 * 双主题：深色（石墨绿）与亮色（冷灰日光，方案 B），由顶栏单按钮切换。
 */
export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'binbot-theme';

export const COLOR_TOKENS = {
  background: '#101113',
  foreground: '#F2F3F5',
  card: '#17181B',
  'card-foreground': '#F2F3F5',
  popover: '#17181B',
  'popover-foreground': '#F2F3F5',
  primary: '#3DDC84',
  'primary-foreground': '#0B0F0C',
  secondary: '#2A2D32',
  'secondary-foreground': '#F2F3F5',
  muted: '#1F2125',
  'muted-foreground': '#9BA1AB',
  accent: '#2A2D32',
  'accent-foreground': '#F2F3F5',
  destructive: '#F0625A',
  border: '#22252A',
  input: '#34373D',
  ring: '#5B9DFF',
  sidebar: '#17181B',
  'sidebar-foreground': '#F2F3F5',
} as const;

/** 亮色主题（方案 B · 冷灰日光）。 */
export const LIGHT_COLOR_TOKENS = {
  background: '#F6F7F9',
  foreground: '#171A1F',
  card: '#EEF0F3',
  'card-foreground': '#171A1F',
  popover: '#EEF0F3',
  'popover-foreground': '#171A1F',
  primary: '#0E855C',
  'primary-foreground': '#FFFFFF',
  secondary: '#DCE0E6',
  'secondary-foreground': '#171A1F',
  muted: '#E5E8EC',
  'muted-foreground': '#59616D',
  accent: '#DCE0E6',
  'accent-foreground': '#171A1F',
  destructive: '#C63A3C',
  border: '#D6DAE1',
  input: '#C2C8D1',
  ring: '#2563EB',
  sidebar: '#EEF0F3',
  'sidebar-foreground': '#171A1F',
} as const;

/** 三级辅助墨色：行号 / 占位 / 禁用。 */
export const DIM_TOKEN = '#6B717B';
export const LIGHT_DIM_TOKEN = '#858D99';

/** 语法色（只属于被编辑的内容）。 */
export const SYNTAX_TOKENS = {
  'syn-kw': '#B79CFF',
  'syn-typ': '#7CC4F5',
  'syn-str': '#8FD9A8',
  'syn-num': '#E9B27A',
  'syn-com': '#6B717B',
  'syn-fn': '#9CC2FF',
  'syn-pn': '#9BA1AB',
} as const;

export const LIGHT_SYNTAX_TOKENS = {
  'syn-kw': '#6440BC',
  'syn-typ': '#1A639F',
  'syn-str': '#1D7552',
  'syn-num': '#9A5919',
  'syn-com': '#68717D',
  'syn-fn': '#2A5C9E',
  'syn-pn': '#59616D',
} as const;

const FONT_TOKENS = {
  'ui-font-family': '"Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif',
  'code-font-family': '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, "PingFang SC", monospace',
} as const;

/** 非颜色类效果令牌（原样写入）。 */
export const EFFECT_TOKENS = {
  'selection-bg': 'rgba(91, 157, 255, 0.28)',
  'active-line-bg': '#1F2125',
  'glow': '0 0 8px rgba(61, 220, 132, 0.35)',
  'floating-shadow': '0 24px 60px rgba(0, 0, 0, 0.55)',
  'scrim': 'rgba(2, 6, 23, 0.62)',
  ...FONT_TOKENS,
} as const;

export const LIGHT_EFFECT_TOKENS = {
  'selection-bg': 'rgba(37, 99, 235, 0.18)',
  'active-line-bg': '#E9ECF0',
  'glow': '0 0 6px rgba(14, 133, 92, 0.28)',
  'floating-shadow': '0 18px 48px rgba(15, 23, 42, 0.16)',
  'scrim': 'rgba(15, 23, 42, 0.32)',
  ...FONT_TOKENS,
} as const;

/** 动效令牌（Motion Spec v1）。 */
export const MOTION_TOKENS = {
  'motion-fast': '80ms',
  'motion-base': '120ms',
  'motion-panel': '160ms',
  'motion-hold': '600ms',
  'motion-loop': '800ms',
  'motion-pulse': '850ms',
  'ease-out': 'cubic-bezier(0.16, 1, 0.3, 1)',
  'ease-in': 'cubic-bezier(0.55, 0, 1, 0.45)',
  'ease-in-out': 'cubic-bezier(0.45, 0, 0.55, 1)',
  'ease-spring': 'cubic-bezier(0.3, 1.25, 0.5, 1)',
} as const;

export const COLOR_TOKEN_NAMES = Object.keys(COLOR_TOKENS) as (keyof typeof COLOR_TOKENS)[];
export const SYNTAX_TOKEN_NAMES = Object.keys(SYNTAX_TOKENS) as (keyof typeof SYNTAX_TOKENS)[];

export function hexToRgbTriplet(hex: string): string {
  const value = hex.replace('#', '');
  const full = value.length === 3
    ? value.split('').map((char) => char + char).join('')
    : value;
  const int = Number.parseInt(full, 16);
  return `${(int >> 16) & 255} ${(int >> 8) & 255} ${int & 255}`;
}

export function getStoredTheme(): ThemeMode {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function setStoredTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    /* ignore: theme persistence is best-effort */
  }
}

/** 把当前主题的颜色 / 效果 / 语法 / 动效令牌写入 :root（默认读取已保存主题）。 */
export function applyTheme(theme: ThemeMode = getStoredTheme()): void {
  const root = document.documentElement;
  const colors = theme === 'light' ? LIGHT_COLOR_TOKENS : COLOR_TOKENS;
  const syntax = theme === 'light' ? LIGHT_SYNTAX_TOKENS : SYNTAX_TOKENS;
  const effects = theme === 'light' ? LIGHT_EFFECT_TOKENS : EFFECT_TOKENS;
  for (const name of COLOR_TOKEN_NAMES) {
    root.style.setProperty(`--${name}`, hexToRgbTriplet(colors[name]));
  }
  for (const name of SYNTAX_TOKEN_NAMES) {
    root.style.setProperty(`--${name}`, hexToRgbTriplet(syntax[name]));
  }
  root.style.setProperty('--dim', hexToRgbTriplet(theme === 'light' ? LIGHT_DIM_TOKEN : DIM_TOKEN));
  for (const [name, value] of Object.entries(effects)) {
    root.style.setProperty(`--${name}`, value);
  }
  for (const [name, value] of Object.entries(MOTION_TOKENS)) {
    root.style.setProperty(`--${name}`, value);
  }
  root.classList.toggle('dark', theme === 'dark');
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}
