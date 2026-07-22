import { create } from 'zustand';
import type { Tab, ThemeMode, DirEntry } from '../types.ts';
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

interface EditorState {
  // State
  tabs: Tab[];
  activeTabId: string | null;
  theme: ThemeMode;
  folderPath: string | null;        // 当前打开的文件夹路径
  folderTree: DirEntry[] | null;    // 文件夹树结构
  folderTreeVersion: number;        // 文件夹树刷新版本
  sidebarVisible: boolean;          // 侧边栏是否可见

  // Tab actions
  addTab: (tab: Omit<Tab, 'id' | 'isDirty' | 'isMissing' | 'cursorLine' | 'cursorCol'>) => void;
  insertRestoredTab: (index: number, tab: Omit<Tab, 'id' | 'isDirty' | 'isMissing'>, activate: boolean) => void;
  reorderTab: (draggedId: string, targetId: string, placement: TabDropPlacement) => void;
  closeTab: (id: string) => void;
  closeOtherTabs: (id: string) => void;    // 关闭除指定 tab 外的所有
  closeAllTabs: () => void;                // 关闭全部
  closeSavedTabs: () => void;              // 关闭所有 isDirty=false 的
  closeTabsToRight: (id: string) => void;  // 关闭指定 tab 右侧的所有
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
  getActiveTab: () => Tab | undefined;
}

let nextId = 1;
const generateId = () => `tab-${nextId++}-${Date.now()}`;

/**
 * 将当前会话（标签页、活动标签、文件夹）持久化到 localStorage。
 * 有路径的文件仅保存元数据，重启时从磁盘重新读取；无路径的 untitled 文件保存内容。
 */
export function saveSession(state: EditorState) {
  try {
    // 设置 tab 不持久化到 session
    const persistTabs = state.tabs;
    const session = {
      tabs: persistTabs.map(t => ({
        name: t.name,
        path: t.path,
        language: t.language,
        cursorLine: t.cursorLine,
        cursorCol: t.cursorCol,
        ...(t.path ? {} : { content: t.content }), // 仅无路径的文件保存内容
      })),
      activeTabIndex: persistTabs.findIndex(t => t.id === state.activeTabId),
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
      const existing = tabs.find(t => t.path === tabData.path);
      if (existing) {
        set({
          activeTabId: existing.id,
          tabs: tabs.map(t => t.id === existing.id ? { ...t, isMissing: false } : t),
        });
        saveSession(get());
        return;
      }
    }
    const newTab: Tab = {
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

      const restored: Tab = {
        ...tabData,
        id: generateId(),
        isDirty: false,
        isMissing: false,
      };
      const tabs = [...state.tabs];
      tabs.splice(Math.max(0, Math.min(index, tabs.length)), 0, restored);
      return {
        tabs,
        activeTabId: activate ? restored.id : state.activeTabId,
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
    const idx = tabs.findIndex(t => t.id === id);
    const newTabs = tabs.filter(t => t.id !== id);
    let newActiveId: string | null = null;
    if (newTabs.length > 0) {
      if (activeTabId === id) {
        // Switch to adjacent tab
        newActiveId = newTabs[Math.min(idx, newTabs.length - 1)].id;
      } else {
        newActiveId = activeTabId;
      }
    }
    set({ tabs: newTabs, activeTabId: newActiveId });
    saveSession(get());
  },

  closeOtherTabs: (id) => {
    const { tabs } = get();
    const target = tabs.find(t => t.id === id);
    if (!target) return;
    set({ tabs: [target], activeTabId: target.id });
    saveSession(get());
  },

  closeAllTabs: () => {
    set({ tabs: [], activeTabId: null });
    saveSession(get());
  },

  closeSavedTabs: () => {
    const { tabs, activeTabId } = get();
    const newTabs = tabs.filter(t => t.isDirty);
    const newActiveId = newTabs.some(t => t.id === activeTabId)
      ? activeTabId
      : (newTabs.length > 0 ? newTabs[newTabs.length - 1].id : null);
    set({ tabs: newTabs, activeTabId: newActiveId });
    saveSession(get());
  },

  closeTabsToRight: (id) => {
    const { tabs, activeTabId } = get();
    const idx = tabs.findIndex(t => t.id === id);
    if (idx === -1) return;
    const newTabs = tabs.slice(0, idx + 1);
    const newActiveId = newTabs.some(t => t.id === activeTabId)
      ? activeTabId
      : id;
    set({ tabs: newTabs, activeTabId: newActiveId });
    saveSession(get());
  },

  setActiveTab: (id) => {
    set({ activeTabId: id });
    saveSession(get());
  },

  updateContent: (id, content) => {
    set((state) => ({
      tabs: state.tabs.map(t =>
        t.id === id ? { ...t, content, isDirty: true } : t
      ),
    }));
  },

  markSaved: (id, path?) => {
    set((state) => ({
      tabs: state.tabs.map(t =>
        t.id === id
          ? {
              ...t,
              isDirty: false,
              isMissing: false,
              ...(path ? { path, name: path.split(/[\\/]/).pop() || t.name, language: detectLanguage(path) } : {}),
            }
          : t
      ),
    }));
    saveSession(get());
  },

  updateCursor: (id, line, col) => {
    set((state) => ({
      tabs: state.tabs.map(t =>
        t.id === id ? { ...t, cursorLine: line, cursorCol: col } : t
      ),
    }));
  },

  setLanguage: (id, language) => {
    set((state) => ({
      tabs: state.tabs.map(t =>
        t.id === id ? { ...t, language } : t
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
