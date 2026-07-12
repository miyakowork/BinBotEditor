import { create } from 'zustand';
import { clampFilenameMaxChars, DEFAULT_AI_FILENAME_MAX_CHARS } from '../ai/filename.ts';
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
  markdownLivePreview: boolean;  // Typora 式 Markdown 实时预览，default true
  aiAutoFilename: boolean;
  aiFilenameMaxChars: number;

  // 侧边栏
  sidebarFontSize: number;     // 10-24, default 16
  sidebarFontFamily: string;   // default '-apple-system, BlinkMacSystemFont, sans-serif'
  sidebarLineHeight: number;   // 1.0-2.0, default 1.4
  sidebarIndent: number;       // 8-24 px, default 12

  // 文件树
  showHidden: boolean;         // 是否显示以 . 开头的隐藏文件夹，默认 false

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
  initialCategory: 'ai' | null;
  openSettings: (category?: 'ai') => void;
  closeSettings: () => void;
}

const STORAGE_KEY = 'editorSettings';

const DEFAULT_SETTINGS: EditorSettings = {
  fontSize: 16,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace',
  editorLineHeight: 1.5,
  tabSize: 4,
  wordWrap: false,
  lineNumbers: true,
  bracketMatching: true,
  autoSave: 'off',
  markdownLivePreview: true,
  aiAutoFilename: false,
  aiFilenameMaxChars: DEFAULT_AI_FILENAME_MAX_CHARS,
  sidebarFontSize: 16,
  sidebarFontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
  sidebarLineHeight: 1.4,
  sidebarIndent: 12,
  uiFontSize: 16,
  uiFontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
  showHidden: false,
  defaultFolder: null,
  shortcuts: defaultShortcuts(),
};

/** 从 localStorage 读取设置，与默认值合并以兼容旧数据。 */
function loadSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const safeParsed = { ...parsed };
    delete safeParsed.apiKey;
    delete safeParsed.api_key;
    const settings = {
      ...DEFAULT_SETTINGS,
      ...safeParsed,
      aiFilenameMaxChars: clampFilenameMaxChars(parsed.aiFilenameMaxChars),
      aiAutoFilename: parsed.aiAutoFilename === true,
      // 快捷键需要深合并，避免旧数据缺少新增命令的默认绑定。
      shortcuts: { ...DEFAULT_SETTINGS.shortcuts, ...(parsed.shortcuts ?? {}) },
    };
    if (
      Object.prototype.hasOwnProperty.call(parsed, 'apiKey')
      || Object.prototype.hasOwnProperty.call(parsed, 'api_key')
      || parsed.aiAutoFilename !== settings.aiAutoFilename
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
  initialCategory: null,

  updateSetting: (key, value) => {
    set((state) => {
      const next = {
        ...state.settings,
        [key]: key === 'aiFilenameMaxChars' ? clampFilenameMaxChars(value) : value,
      };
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

  openSettings: (category) => set({ isOpen: true, initialCategory: category ?? null }),
  closeSettings: () => set({ isOpen: false, initialCategory: null }),
}));
