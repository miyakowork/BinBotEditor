import { create } from 'zustand';
import type { DirEntry, FileTab, ThemeMode } from '../types.ts';
import { detectLanguage } from '../utils/languages.ts';
import { migrateRenamedPath } from '../utils/pathRename.ts';
import { reorderTabItems } from '../utils/tabOrder.ts';
import type { TabDropPlacement } from '../utils/tabOrder.ts';

export interface SearchResultItem {
  file_path: string;
  file_name: string;
  line_number: number;
  line_content: string;
}

type NewFileTab = Omit<FileTab, 'id' | 'isDirty' | 'isMissing' | 'cursorLine' | 'cursorCol'>;
type RestoredFileTab = Omit<FileTab, 'id' | 'isDirty' | 'isMissing'>;

interface EditorState {
  // State
  tabs: FileTab[];
  activeTabId: string | null;
  theme: ThemeMode;
  folderPath: string | null;        // 当前打开的文件夹路径
  folderTree: DirEntry[] | null;    // 文件夹树结构
  folderTreeVersion: number;        // 文件夹树刷新版本
  sidebarVisible: boolean;          // 侧边栏是否可见

  // Tab actions
  addTab: (tab: NewFileTab) => void;
  insertRestoredTab: (index: number, tab: RestoredFileTab, activate: boolean) => void;
  reorderTab: (draggedId: string, targetId: string, placement: TabDropPlacement) => void;
  closeTab: (id: string) => void;
  setActiveTab: (id: string) => void;
  updateContent: (id: string, content: string) => void;
  markSaved: (id: string, path?: string) => void;
  updateCursor: (id: string, line: number, col: number) => void;
  setLanguage: (id: string, language: string) => void;
  setMissingFiles: (results: Array<{ id: string; isMissing: boolean }>) => void;
  renameOpenPaths: (oldPath: string, newPath: string, renamedDirectory: boolean) => void;
  renameUnsavedTab: (id: string, name: string) => void;

  // Folder actions
  openFolder: (path: string, tree: DirEntry[]) => void;
  restoreFolder: (path: string, tree: DirEntry[]) => void;
  refreshFolderTree: (tree: DirEntry[]) => void;
  closeFolder: () => void;
  toggleSidebar: () => void;

  // Theme
  toggleTheme: () => void;

  // Global Search (在文件中查找)
  globalSearchOpen: boolean;
  globalSearchQuery: string;
  globalSearchResults: SearchResultItem[];
  globalSearchLoading: boolean;
  pendingGoToLine: number | null;  // 跳转到指定行号（搜索结果点击后）
  openGlobalSearch: () => void;
  closeGlobalSearch: () => void;
  setGlobalSearchQuery: (q: string) => void;
  setGlobalSearchResults: (results: SearchResultItem[]) => void;
  setGlobalSearchLoading: (loading: boolean) => void;
  setPendingGoToLine: (line: number | null) => void;

  // Helpers
  getActiveTab: () => FileTab | undefined;
}

let nextId = 1;
const generateId = () => `tab-${nextId++}-${Date.now()}`;

/**
 * 将当前会话（标签页、活动标签、文件夹）持久化到 localStorage。
 * 有路径的文件仅保存元数据，重启时从磁盘重新读取；无路径的 untitled 文件保存内容。
 */
export function saveSession(state: EditorState) {
  try {
    const activeTabIndex = state.tabs.findIndex((tab) => tab.id === state.activeTabId);
    const session = {
      tabs: state.tabs.map(t => ({
        name: t.name,
        path: t.path,
        language: t.language,
        cursorLine: t.cursorLine,
        cursorCol: t.cursorCol,
        ...(t.path ? {} : { content: t.content }), // 仅无路径的文件保存内容
      })),
      activeTabIndex: activeTabIndex >= 0 ? activeTabIndex : (state.tabs.length > 0 ? 0 : -1),
      folderPath: state.folderPath,
    };
    localStorage.setItem('editorSession', JSON.stringify(session));
  } catch {
    // localStorage 写入失败，忽略
  }
}

export const useEditorStore = create<EditorState>((set, get) => ({
  tabs: [],
  activeTabId: null,
  theme: (localStorage.getItem('theme') as ThemeMode) || 'dark',
  folderPath: null,
  folderTree: null,
  folderTreeVersion: 0,
  sidebarVisible: true,

  // Global Search
  globalSearchOpen: false,
  globalSearchQuery: '',
  globalSearchResults: [],
  globalSearchLoading: false,
  pendingGoToLine: null,
  openGlobalSearch: () => set({ globalSearchOpen: true }),
  closeGlobalSearch: () => set({ globalSearchOpen: false, globalSearchResults: [], globalSearchQuery: '' }),
  setGlobalSearchQuery: (q) => set({ globalSearchQuery: q }),
  setGlobalSearchResults: (results) => set({ globalSearchResults: results }),
  setGlobalSearchLoading: (loading) => set({ globalSearchLoading: loading }),
  setPendingGoToLine: (line) => set({ pendingGoToLine: line }),

  addTab: (tabData) => {
    const { tabs } = get();
    // If file already open (by path), just switch to it
    if (tabData.path) {
      const existing = tabs.find((tab) => tab.path === tabData.path);
      if (existing) {
        set({
          activeTabId: existing.id,
          tabs: tabs.map((tab) => tab.id === existing.id ? { ...existing, isMissing: false } : tab),
        });
        saveSession(get());
        return;
      }
    }
    const newTab: FileTab = {
      ...tabData,
      id: generateId(),
      isDirty: false,
      isMissing: false,
      cursorLine: 1,
      cursorCol: 1,
    };
    set({ tabs: [...tabs, newTab], activeTabId: newTab.id });
    saveSession(get());
  },

  insertRestoredTab: (index, tabData, activate) => {
    set((state) => {
      const existing = tabData.path
        ? state.tabs.find((tab) => tab.path === tabData.path)
        : undefined;
      if (existing) {
        return activate ? { activeTabId: existing.id } : state;
      }

      const restored: FileTab = {
        ...tabData,
        id: generateId(),
        isDirty: false,
        isMissing: false,
      };
      const tabs = [...state.tabs];
      tabs.splice(Math.max(0, index), 0, restored);
      return {
        tabs,
        activeTabId: activate || !state.activeTabId ? restored.id : state.activeTabId,
      };
    });
  },

  reorderTab: (draggedId, targetId, placement) => {
    const { tabs } = get();
    const reorderedTabs = reorderTabItems(tabs, draggedId, targetId, placement);
    if (reorderedTabs === tabs) return;
    set({ tabs: reorderedTabs });
    saveSession(get());
  },

  closeTab: (id) => {
    const { tabs, activeTabId } = get();
    const index = tabs.findIndex((tab) => tab.id === id);
    if (index === -1) return;
    const remaining = tabs.filter((tab) => tab.id !== id);
    set({
      tabs: remaining,
      activeTabId: activeTabId === id
        ? (remaining[index] ?? remaining[index - 1])?.id ?? null
        : activeTabId,
    });
    saveSession(get());
  },

  setActiveTab: (id) => {
    if (!get().tabs.some((tab) => tab.id === id)) return;
    set({ activeTabId: id });
    saveSession(get());
  },

  updateContent: (id, content) => {
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === id ? { ...tab, content, isDirty: true } : tab
      ),
    }));
  },

  markSaved: (id, path?) => {
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === id
          ? {
              ...tab,
              isDirty: false,
              isMissing: false,
              ...(path ? { path, name: path.split(/[\\/]/).pop() || tab.name, language: detectLanguage(path) } : {}),
            }
          : tab
      ),
    }));
    saveSession(get());
  },

  updateCursor: (id, line, col) => {
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === id ? { ...tab, cursorLine: line, cursorCol: col } : tab
      ),
    }));
  },

  setLanguage: (id, language) => {
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        tab.id === id ? { ...tab, language } : tab
      ),
    }));
    saveSession(get());
  },

  setMissingFiles: (results) => {
    const missingById = new Map(results.map(({ id, isMissing }) => [id, isMissing]));
    set((state) => ({
      tabs: state.tabs.map((tab) => {
        const isMissing = missingById.get(tab.id);
        return isMissing === undefined || isMissing === tab.isMissing
          ? tab
          : { ...tab, isMissing };
      }),
    }));
  },

  renameOpenPaths: (oldPath, newPath, renamedDirectory) => {
    set((state) => ({
      tabs: state.tabs.map((tab) => {
        if (!tab.path) return tab;
        const migratedPath = migrateRenamedPath(tab.path, oldPath, newPath, renamedDirectory);
        if (!migratedPath) return tab;
        const name = migratedPath.split(/[\\/]/).pop() || tab.name;
        return {
          ...tab,
          path: migratedPath,
          name,
          language: detectLanguage(migratedPath, tab.content),
          isMissing: false,
        };
      }),
    }));
    saveSession(get());
  },

  renameUnsavedTab: (id, name) => {
    set((state) => ({
      tabs: state.tabs.map((tab) => (
        tab.id === id && tab.path === null ? { ...tab, name } : tab
      )),
    }));
    saveSession(get());
  },

  toggleTheme: () => {
    set((state) => {
      const newTheme = state.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('theme', newTheme);
      return { theme: newTheme };
    });
  },

  openFolder: (path, tree) => {
    set((state) => ({
      folderPath: path,
      folderTree: tree,
      folderTreeVersion: state.folderTreeVersion + 1,
      sidebarVisible: true,
    }));
    saveSession(get());
  },

  restoreFolder: (path, tree) => {
    set((state) => ({
      folderPath: path,
      folderTree: tree,
      folderTreeVersion: state.folderTreeVersion + 1,
      sidebarVisible: true,
    }));
  },

  refreshFolderTree: (tree) => {
    set((state) => ({
      folderTree: tree,
      folderTreeVersion: state.folderTreeVersion + 1,
    }));
  },

  closeFolder: () => {
    set({ folderPath: null, folderTree: null });
    saveSession(get());
  },

  toggleSidebar: () => {
    set((state) => ({ sidebarVisible: !state.sidebarVisible }));
  },

  getActiveTab: () => {
    const { tabs, activeTabId } = get();
    return tabs.find(t => t.id === activeTabId);
  },
}));
