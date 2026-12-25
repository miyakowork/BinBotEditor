import { create } from 'zustand';
import { defaultShortcuts, shortcutDef } from '../utils/shortcuts.ts';

export interface EditorSettings {
  // 编辑器
  fontSize: number;         // 12-24, default 16
  fontFamily: string;       // default 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace'
  editorLineHeight: number; // 1.0-2.0, default 1.5
  tabSize: number;          // 2 | 4 | 8, default 4
  wordWrap: boolean;        // default false
  lineNumbers: boolean;     // default true
  bracketMatching: boolean; // default true
  autoSave: 'off' | '1s' | '5s'; // default 'off'

  // 侧边栏
  sidebarFontSize: number;     // 10-24, default 16
  sidebarFontFamily: string;   // default '-apple-system, BlinkMacSystemFont, sans-serif'
  sidebarLineHeight: number;   // 1.0-2.0, default 1.4
  sidebarIndent: number;       // 8-24 px, default 12

  // 工作目录
  defaultFolder: string | null; // 默认工作目录（启动时自动打开），null 表示未设置

  // 界面（UI 组件统一字体）
  uiFontSize: number;          // 10-18, default 16
  uiFontFamily: string;        // default '-apple-system, BlinkMacSystemFont, sans-serif'

  // 快捷键（id -> 加速键字符串，如 'CmdOrCtrl+Shift+F'；空字符串表示未绑定）
  shortcuts: Record<string, string>;
}

interface SettingsState {
  settings: EditorSettings;
  updateSetting: <K extends keyof EditorSettings>(key: K, value: EditorSettings[K]) => void;
  updateShortcut: (id: string, accel: string) => void;
  resetShortcut: (id: string) => void;
  resetAllShortcuts: () => void;
  isOpen: boolean;
  openSettings: () => void;
  closeSettings: () => void;
}

const UI_FONT_STACK = 'Inter, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
const CODE_FONT_STACK = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, monospace';
const LEGACY_UI_FONT_STACK = '-apple-system, BlinkMacSystemFont, sans-serif';
const LEGACY_CODE_FONT_STACK = 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace';

/** 旧版默认字体字符串迁移到 A′ 默认字体；缺失或自定义字体回退到默认值 / 保持不变。 */
function migrateFontValue(value: unknown, legacy: string, next: string): string {
  if (typeof value !== 'string' || value.length === 0) return next;
  return value === legacy ? next : value;
}

const STORAGE_KEY = 'editorSettings';

const DEFAULT_SETTINGS: EditorSettings = {
  fontSize: 16,
  fontFamily: CODE_FONT_STACK,
  editorLineHeight: 1.5,
  tabSize: 4,
  wordWrap: false,
  lineNumbers: true,
  bracketMatching: true,
  autoSave: 'off',
  sidebarFontSize: 16,
  sidebarFontFamily: UI_FONT_STACK,
  sidebarLineHeight: 1.4,
  sidebarIndent: 12,
  uiFontSize: 16,
  uiFontFamily: UI_FONT_STACK,
  defaultFolder: null,
  shortcuts: defaultShortcuts(),
};

/** 从 localStorage 读取设置，与默认值合并以兼容旧数据。 */
function loadSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    // 只恢复当前支持的字段，避免把已移除的设置和旧凭据再次写入本地。
    const safeParsed = Object.fromEntries(
      Object.entries(parsed).filter(([key]) => (
        Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key)
      )),
    );
    const savedShortcuts = Object.entries(parsed.shortcuts ?? {});
    const validShortcuts = savedShortcuts.filter(([id, value]) => (
      typeof value === 'string' && shortcutDef(id)
    ));
    const settings = {
      ...DEFAULT_SETTINGS,
      ...safeParsed,
      fontFamily: migrateFontValue(safeParsed.fontFamily, LEGACY_CODE_FONT_STACK, CODE_FONT_STACK),
      sidebarFontFamily: migrateFontValue(safeParsed.sidebarFontFamily, LEGACY_UI_FONT_STACK, UI_FONT_STACK),
      uiFontFamily: migrateFontValue(safeParsed.uiFontFamily, LEGACY_UI_FONT_STACK, UI_FONT_STACK),
      // 快捷键需要深合并，避免旧数据缺少新增命令的默认绑定。
      shortcuts: { ...DEFAULT_SETTINGS.shortcuts, ...Object.fromEntries(validShortcuts) },
    };
    const fontsMigrated = safeParsed.fontFamily === LEGACY_CODE_FONT_STACK
      || safeParsed.sidebarFontFamily === LEGACY_UI_FONT_STACK
      || safeParsed.uiFontFamily === LEGACY_UI_FONT_STACK;
    if (
      Object.keys(safeParsed).length !== Object.keys(parsed).length
      || validShortcuts.length !== savedShortcuts.length
      || fontsMigrated
    ) {
      persistSettings(settings);
    }
    return settings;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** 持久化设置到 localStorage。 */
function persistSettings(settings: EditorSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // localStorage 写入失败，忽略
  }
}

export const useSettingsStore = create<SettingsState>((set) => ({
  settings: loadSettings(),
  isOpen: false,

  updateSetting: (key, value) => {
    set((state) => {
      const next = { ...state.settings, [key]: value };
      persistSettings(next);
      return { settings: next };
    });
  },

  updateShortcut: (id, accel) => {
    set((state) => {
      const nextShortcuts = { ...state.settings.shortcuts, [id]: accel };
      const next = { ...state.settings, shortcuts: nextShortcuts };
      persistSettings(next);
      return { settings: next };
    });
  },

  resetShortcut: (id) => {
    set((state) => {
      const def = shortcutDef(id);
      if (!def) return state;
      const nextShortcuts = { ...state.settings.shortcuts, [id]: def.defaultAccel };
      const next = { ...state.settings, shortcuts: nextShortcuts };
      persistSettings(next);
      return { settings: next };
    });
  },

  resetAllShortcuts: () => {
    set((state) => {
      const next = { ...state.settings, shortcuts: defaultShortcuts() };
      persistSettings(next);
      return { settings: next };
    });
  },

  openSettings: () => set({ isOpen: true }),
  closeSettings: () => set({ isOpen: false }),
}));
