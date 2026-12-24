import { create } from 'zustand';
import type { ITheme } from '@xterm/xterm';
import {
  COLOR_TOKENS, EFFECT_TOKENS, SYNTAX_TOKENS,
  LIGHT_COLOR_TOKENS, LIGHT_EFFECT_TOKENS, LIGHT_SYNTAX_TOKENS, type ThemeMode,
} from '../theme/tokens.ts';

export interface KeywordRule {
  keyword: string;
  color: string;
  caseSensitive: boolean;
  wholeWord: boolean;
}

export interface TerminalPreferences {
  isolated: boolean;
  fontFamily: string | null;
  fontSize: number | null;
  lineHeight: number;
  cursorStyle: 'bar' | 'block' | 'underline';
  cursorBlink: boolean;
  highlightLogs: boolean;
  rules: KeywordRule[];
}

export const DEFAULT_TERMINAL_PREFERENCES: TerminalPreferences = {
  isolated: false,
  fontFamily: null, fontSize: null, lineHeight: 1.35,
  cursorStyle: 'bar', cursorBlink: true, highlightLogs: true, rules: [],
};

export const MAX_KEYWORDS = 16;
export const MAX_KEYWORD_LENGTH = 64;
const STORAGE_KEY = 'binbot-terminal-preferences';

// Used in xterm's injected font-family declaration. Only permit a quoted family
// from the font picker and a monospace fallback, never arbitrary stylesheet text.
export function terminalFontFamily(name: string): string | null {
  return /^[\p{L}\p{N}\p{M} _.,()+'-]{1,100}$/u.test(name) ? `"${name}", monospace` : null;
}

export function normalizeTerminalPreferences(value: unknown): TerminalPreferences {
  const prefs = (value ?? {}) as Partial<TerminalPreferences>;
  const ruleList = Array.isArray(prefs.rules) ? prefs.rules.slice(0, MAX_KEYWORDS) : [];
  const rules: KeywordRule[] = [];
  for (const rule of ruleList) {
    if (typeof rule?.keyword !== 'string' || typeof rule.color !== 'string') continue;
    const keyword = rule.keyword.trim();
    if (!keyword || keyword.length > MAX_KEYWORD_LENGTH || /[\x00-\x1f\x7f]/.test(keyword)
      || !/^#[0-9a-f]{6}$/i.test(rule.color)) continue;
    rules.push({ keyword, color: rule.color, caseSensitive: rule.caseSensitive === true, wholeWord: rule.wholeWord === true });
  }
  const font = typeof prefs.fontFamily === 'string' && /^"([^"]+)", monospace$/.exec(prefs.fontFamily);
  return {
    isolated: prefs.isolated === true,
    fontFamily: font ? terminalFontFamily(font[1]) : null,
    fontSize: typeof prefs.fontSize === 'number' && Number.isInteger(prefs.fontSize)
      && prefs.fontSize >= 10 && prefs.fontSize <= 32 ? prefs.fontSize : null,
    lineHeight: typeof prefs.lineHeight === 'number' && prefs.lineHeight >= 1 && prefs.lineHeight <= 2
      ? prefs.lineHeight : DEFAULT_TERMINAL_PREFERENCES.lineHeight,
    cursorStyle: prefs.cursorStyle === 'block' || prefs.cursorStyle === 'underline' ? prefs.cursorStyle : 'bar',
    cursorBlink: prefs.cursorBlink !== false,
    highlightLogs: prefs.highlightLogs !== false,
    rules,
  };
}

function loadPreferences() {
  try {
    return normalizeTerminalPreferences(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return DEFAULT_TERMINAL_PREFERENCES;
  }
}

export const useTerminalPreferences = create<TerminalPreferences>(() => loadPreferences());

export function saveTerminalPreferences(value: TerminalPreferences) {
  const prefs = normalizeTerminalPreferences(value);
  useTerminalPreferences.setState(prefs, true);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch { /* Storage can be unavailable. Keep the new preferences in memory. */ }
}

// Derive vivid ANSI variants from the editor's syntax palette. On a light
// canvas these need deeper ink, not a blend towards white.
function mix(a: string, b: string, fraction: number) {
  return '#' + [1, 3, 5].map(i => Math.round(
    parseInt(a.slice(i, i + 2), 16) * (1 - fraction) + parseInt(b.slice(i, i + 2), 16) * fraction,
  ).toString(16).padStart(2, '0')).join('');
}

export function terminalTheme(mode: ThemeMode) {
  const light = mode === 'light';
  const colors = light ? LIGHT_COLOR_TOKENS : COLOR_TOKENS;
  const syntax = light ? LIGHT_SYNTAX_TOKENS : SYNTAX_TOKENS;
  const vivid = (color: string) => mix(color, colors.foreground, 0.22);
  return {
    background: colors.background,
    foreground: mix(colors.foreground, colors.background, 0.08),
    cursor: colors.primary,
    cursorAccent: colors.background,
    selectionBackground: (light ? LIGHT_EFFECT_TOKENS : EFFECT_TOKENS)['selection-bg'],
    black: light ? colors.foreground : colors.input,
    red: colors.destructive,
    green: syntax['syn-str'],
    yellow: syntax['syn-num'],
    blue: syntax['syn-fn'],
    magenta: syntax['syn-kw'],
    cyan: syntax['syn-typ'],
    white: light ? colors.input : mix(colors.foreground, colors.background, 0.15),
    brightBlack: colors['muted-foreground'],
    brightRed: vivid(colors.destructive),
    brightGreen: vivid(syntax['syn-str']),
    brightYellow: vivid(syntax['syn-num']),
    brightBlue: vivid(syntax['syn-fn']),
    brightMagenta: vivid(syntax['syn-kw']),
    brightCyan: vivid(syntax['syn-typ']),
    brightWhite: light ? colors['primary-foreground'] : colors.foreground,
  } satisfies ITheme;
}
