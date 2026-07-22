import { create } from 'zustand';
import { clampFilenameMaxChars, DEFAULT_AI_FILENAME_MAX_CHARS } from '../ai/filename.ts';
import {
  BOOTSTRAP_AI_MODEL_BY_PROVIDER,
  DEFAULT_AI_PROVIDER_ID,
} from '../ai/providers.ts';
import type { AiProviderDescriptor } from '../ai/types.ts';
import { defaultShortcuts, shortcutDef } from '../utils/shortcuts.ts';
import { DEFAULT_MAX_TOOL_TABS, normalizeMaxToolTabs } from '../utils/toolTabLimit.ts';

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
  aiProviderId: string;
  aiModelByProvider: Record<string, string>;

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
  maxToolTabs: number;         // 1-20, default 5

  // 快捷键（id -> 加速键字符串，如 'CmdOrCtrl+Shift+F'；空字符串表示未绑定）
  shortcuts: Record<string, string>;
}

interface SettingsState {
  settings: EditorSettings;
  updateSetting: <K extends keyof EditorSettings>(key: K, value: EditorSettings[K]) => void;
  updateShortcut: (id: string, accel: string) => void;
  resetShortcut: (id: string) => void;
  resetAllShortcuts: () => void;
  setAiProvider: (providerId: string) => void;
  setAiModel: (providerId: string, modelId: string) => void;
  reconcileAiSelection: (catalog: AiProviderDescriptor[]) => void;
  isOpen: boolean;
  initialCategory: 'ai' | 'ui' | null;
  initialTarget: 'max-tool-tabs' | null;
  openSettings: (category?: 'ai' | 'ui', target?: 'max-tool-tabs') => void;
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
  aiProviderId: DEFAULT_AI_PROVIDER_ID,
  aiModelByProvider: { ...BOOTSTRAP_AI_MODEL_BY_PROVIDER },
  sidebarFontSize: 16,
  sidebarFontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
  sidebarLineHeight: 1.4,
  sidebarIndent: 12,
  uiFontSize: 16,
  uiFontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
  maxToolTabs: DEFAULT_MAX_TOOL_TABS,
  showHidden: false,
  defaultFolder: null,
  shortcuts: defaultShortcuts(),
};

function stringRecordEquals(value: unknown, expected: Record<string, string>): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  const expectedKeys = Object.keys(expected);
  return entries.length === expectedKeys.length
    && entries.every(([key, entryValue]) => (
      typeof entryValue === 'string' && expected[key] === entryValue
    ));
}

/** 从 localStorage 读取设置，与默认值合并以兼容旧数据。 */
function loadSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const safeParsed = Object.fromEntries(
      Object.entries(parsed).filter(([key]) => !/api_?key/i.test(key)),
    );
    const savedModels = parsed.aiModelByProvider;
    const safeSavedModels = savedModels && typeof savedModels === 'object' && !Array.isArray(savedModels)
      ? Object.fromEntries(
        Object.entries(savedModels).filter(
          ([providerId, modelId]) => providerId.length > 0 && typeof modelId === 'string',
        ),
      )
      : {};
    const settings = {
      ...DEFAULT_SETTINGS,
      ...safeParsed,
      aiFilenameMaxChars: clampFilenameMaxChars(parsed.aiFilenameMaxChars),
      aiAutoFilename: parsed.aiAutoFilename === true,
      aiProviderId: typeof parsed.aiProviderId === 'string'
        ? parsed.aiProviderId
        : DEFAULT_AI_PROVIDER_ID,
      aiModelByProvider: {
        ...BOOTSTRAP_AI_MODEL_BY_PROVIDER,
        ...safeSavedModels,
      },
      maxToolTabs: normalizeMaxToolTabs(parsed.maxToolTabs),
      // 快捷键需要深合并，避免旧数据缺少新增命令的默认绑定。
      shortcuts: { ...DEFAULT_SETTINGS.shortcuts, ...(parsed.shortcuts ?? {}) },
    };
    if (
      Object.keys(parsed).some((key) => /api_?key/i.test(key))
      || parsed.aiAutoFilename !== settings.aiAutoFilename
      || parsed.aiProviderId !== settings.aiProviderId
      || parsed.maxToolTabs !== settings.maxToolTabs
      || !stringRecordEquals(parsed.aiModelByProvider, settings.aiModelByProvider)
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
  initialTarget: null,

  updateSetting: (key, value) => {
    set((state) => {
      const next = {
        ...state.settings,
        [key]: key === 'aiFilenameMaxChars'
          ? clampFilenameMaxChars(value)
          : key === 'maxToolTabs' ? normalizeMaxToolTabs(value) : value,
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

  setAiProvider: (providerId) => {
    set((state) => {
      if (state.settings.aiProviderId === providerId) return state;
      const settings = { ...state.settings, aiProviderId: providerId };
      persistSettings(settings);
      return { settings };
    });
  },

  setAiModel: (providerId, modelId) => {
    set((state) => {
      if (state.settings.aiModelByProvider[providerId] === modelId) return state;
      const settings = {
        ...state.settings,
        aiModelByProvider: { ...state.settings.aiModelByProvider, [providerId]: modelId },
      };
      persistSettings(settings);
      return { settings };
    });
  },

  reconcileAiSelection: (catalog) => {
    set((state) => {
      const providerIds = new Set(catalog.map(({ id }) => id));
      const aiProviderId = providerIds.has(state.settings.aiProviderId)
        ? state.settings.aiProviderId
        : providerIds.has(DEFAULT_AI_PROVIDER_ID)
          ? DEFAULT_AI_PROVIDER_ID
          : catalog[0]?.id ?? DEFAULT_AI_PROVIDER_ID;
      const aiModelByProvider = Object.fromEntries(catalog.map((provider) => {
        const savedModelId = state.settings.aiModelByProvider[provider.id];
        const modelId = provider.models.some(({ id }) => id === savedModelId)
          ? savedModelId
          : provider.defaultModelId;
        return [provider.id, modelId];
      }));
      const currentModels = state.settings.aiModelByProvider;
      const modelIdsChanged = Object.keys(currentModels).length !== Object.keys(aiModelByProvider).length
        || Object.entries(aiModelByProvider).some(([providerId, modelId]) => (
          currentModels[providerId] !== modelId
        ));
      if (state.settings.aiProviderId === aiProviderId && !modelIdsChanged) return state;

      const settings = { ...state.settings, aiProviderId, aiModelByProvider };
      persistSettings(settings);
      return { settings };
    });
  },

  openSettings: (category, target) => set({
    isOpen: true,
    initialCategory: category ?? null,
    initialTarget: target ?? null,
  }),
  closeSettings: () => set({ isOpen: false, initialCategory: null, initialTarget: null }),
}));
