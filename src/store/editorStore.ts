import { isFileTab, toolNames, type TerminalStatus, type WorkspaceTab, type WorkspaceTarget } from '../utils/workspaceTabs.ts';
import { createUntitledName } from '../utils/untitledName.ts';
import { inspectPastedText, pastedUntitledName } from '../utils/pasteToFile.ts';
import { formatJson } from '../editor/jsonTools.ts';
import { useSettingsStore } from './settingsStore.ts';
import { create } from 'zustand';
import type { DirEntry, FileTab } from '../types.ts';
import { detectLanguage } from '../utils/languages.ts';
import { migrateRenamedPath } from '../utils/pathRename.ts';
import { samePath } from '../utils/filePath.ts';
import { reorderTabItems } from '../utils/tabOrder.ts';
import type { TabDropPlacement } from '../utils/tabOrder.ts';

export interface SearchResultItem {
  tabId?: string;
  file_path: string;
  file_name: string;
  line_number: number;
  column_number?: number;
  line_content: string;
}

type NewFileTab = Omit<FileTab, 'id' | 'isDirty' | 'isMissing' | 'cursorLine' | 'cursorCol'>;
type RestoredFileTab = Omit<FileTab, 'id' | 'isDirty' | 'isMissing'>;

interface EditorState {
  // State
  tabs: WorkspaceTab[];
  activeTabId: string | null;
  folderPath: string | null;        // 当前打开的文件夹路径
  folderTree: DirEntry[] | null;    // 文件夹树结构
  folderTreeVersion: number;        // 文件夹树刷新版本
  sidebarVisible: boolean;          // 非终端标签的侧边栏偏好
  terminalSidebarVisible: boolean;  // 仅在本次激活终端期间临时展开

  // Tab actions
  openWorkspaceTab: (target: WorkspaceTarget, replaceId?: string) => void;
  startTextTab: (launcherId: string, content?: string, paste?: boolean) => void;
  setTerminalStatus: (id: string, status: TerminalStatus) => void;
  setTerminalShell: (id: string, shell: string) => void;
  renameTerminalTab: (id: string, label: string) => void;
  addTab: (tab: NewFileTab) => void;
  insertRestoredTab: (index: number, tab: RestoredFileTab, activate: boolean) => void;
  reorderTab: (draggedId: string, targetId: string, placement: TabDropPlacement) => void;
  closeTab: (id: string) => void;
  setActiveTab: (id: string) => void;
  updateContent: (id: string, content: string) => void;
  markSaved: (id: string, written: string, path?: string) => void;
  setSaveError: (id: string, reason: string) => void;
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

  // Global Search (在文件中查找)
  globalSearchOpen: boolean;
  globalSearchQuery: string;
  globalSearchResults: SearchResultItem[];
  globalSearchLoading: boolean;
  pendingGoToColumn: number;
  pendingGoToTabId: string | null;
  pendingGoToLine: number | null;  // 跳转到指定行号（搜索结果点击后）
  openGlobalSearch: () => void;
  closeGlobalSearch: () => void;
  setGlobalSearchQuery: (q: string) => void;
  setGlobalSearchResults: (results: SearchResultItem[]) => void;
  setGlobalSearchLoading: (loading: boolean) => void;
  setPendingGoToLine: (line: number | null, column?: number) => void;

  // Helpers
  getFileTab: (id: string) => FileTab | undefined;
  getActiveTab: () => FileTab | undefined;
}

let nextTerminal = 1;
let nextId = 1;
const generateId = () => `tab-${nextId++}-${Date.now()}`;

/**
 * 将当前会话（标签页、活动标签、文件夹）持久化到 localStorage。
 * 有路径的文件仅保存元数据，重启时从磁盘重新读取；无路径的 untitled 文件保存内容。
 */
export function saveSession(state: EditorState) {
  try {
    const files = state.tabs.filter(isFileTab);
    const activeTabIndex = files.findIndex((tab) => tab.id === state.activeTabId);
    const session = {
      tabs: files.map(t => ({
        name: t.name,
        path: t.path,
        language: t.language,
        cursorLine: t.cursorLine,
        cursorCol: t.cursorCol,
        ...(t.path ? {} : { content: t.content }), // 仅无路径的文件保存内容
      })),
      activeTabIndex: activeTabIndex >= 0 ? activeTabIndex : (files.length > 0 ? 0 : -1),
      folderPath: state.folderPath,
    };
    localStorage.setItem('editorSession', JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export const useEditorStore = create<EditorState>((set, get) => ({
  tabs: [],
  activeTabId: null,
  folderPath: null,
  folderTree: null,
  folderTreeVersion: 0,
  sidebarVisible: true,
  terminalSidebarVisible: false,

  // Global Search
  globalSearchOpen: false,
  globalSearchQuery: '',
  globalSearchResults: [],
  globalSearchLoading: false,
  pendingGoToLine: null,
  pendingGoToTabId: null,
  pendingGoToColumn: 1,
  openGlobalSearch: () => set({ globalSearchOpen: true }),
  closeGlobalSearch: () => set({ globalSearchOpen: false, globalSearchResults: [], globalSearchQuery: '' }),
  setGlobalSearchQuery: (q) => set({ globalSearchQuery: q }),
  setGlobalSearchResults: (results) => set({ globalSearchResults: results }),
  setGlobalSearchLoading: (loading) => set({ globalSearchLoading: loading }),
  setPendingGoToLine: (line, column = 1) => set({
    pendingGoToColumn: column,
    pendingGoToLine: line,
    pendingGoToTabId: line === null ? null : get().activeTabId,
  }),

  openWorkspaceTab: (target, replaceId) => {
    const { tabs, folderPath, activeTabId } = get();
    if (replaceId && (replaceId !== activeTabId || !tabs.some(t => t.id === replaceId && t.kind === 'launcher'))) return;
    if (!replaceId && get().getActiveTab()) saveSession(get());
    const id = replaceId ?? generateId();
    const autoNumber = target === 'terminal' ? nextTerminal++ : undefined;
    const tab: WorkspaceTab = target === 'launcher'
      ? { id, path: null, kind: 'launcher', name: '新建标签' }
      : target === 'terminal'
        ? { id, path: null, kind: 'terminal', directory: folderPath, status: 'starting', autoNumber, name: `终端 · ${autoNumber}` }
        : { id, path: null, kind: 'tool', tool: target, name: toolNames[target] };
    set({
      tabs: replaceId ? tabs.map(t => t.id === id ? tab : t) : [...tabs, tab],
      activeTabId: id,
      terminalSidebarVisible: false,
    });
  },

  startTextTab: (id, content = '', paste = false) => {
    const { tabs, activeTabId } = get();
    if (activeTabId !== id || !tabs.some(t => t.id === id && t.kind === 'launcher')) return;
    const pasted = paste ? inspectPastedText(content) : null;
    const detected = pasted?.fileType;
    const baseName = createUntitledName();
    let cursorLine = 1;
    let cursorCol = 1;
    if (pasted?.jsonSource) {
      // 在创建视图前完成排版，避免先滚到长行末尾再跳回文首。
      try {
        const formatted = formatJson(pasted.jsonSource, useSettingsStore.getState().settings.tabSize);
        if (!formatted.issues.length) content = formatted.text;
      } catch {
        // 深层嵌套等情况可能超出解析器的限制，仍保留完整粘贴原文。
      }
    } else {
      const lines = content.split(/\r\n?|\n/);
      cursorLine = lines.length;
      cursorCol = lines[lines.length - 1].length + 1;
    }
    const file: FileTab = {
      id, path: null, content, isDirty: content.length > 0, isMissing: false,
      name: detected ? pastedUntitledName(baseName, detected.language) : baseName,
      language: detected?.language ?? 'plaintext',
      cursorLine, cursorCol,
    };
    set({ tabs: tabs.map(t => t.id === id ? file : t) });
    saveSession(get());
  },

  setTerminalStatus: (id, status) => set(state => ({
    tabs: state.tabs.map(t => t.id === id && t.kind === 'terminal' ? { ...t, status } : t),
  })),

  // Follow the selected split's actual shell until the user names the tab.
  setTerminalShell: (id, shell) => {
    const { tabs } = get();
    const target = tabs.find(tab => tab.id === id);
    if (target?.kind !== 'terminal' || target.autoNumber == null) return;
    const name = `${shell} · ${target.autoNumber}`;
    if (target.name !== name) set({ tabs: tabs.map(tab => tab === target ? { ...target, name } : tab) });
  },

  // Terminal labels belong to a live session only. They never rename a path.
  renameTerminalTab: (id, label) => {
    const name = label.trim();
    const { tabs } = get();
    const target = tabs.find(tab => tab.id === id);
    if (!name || target?.kind !== 'terminal' || target.name === name) return;
    set({ tabs: tabs.map(tab => tab === target ? { ...target, name, autoNumber: undefined } : tab) });
  },

  addTab: (tabData) => {
    const { tabs } = get();
    // If file already open (by path), just switch to it
    if (tabData.path) {
      const existing = tabs.find((tab) => samePath(tab.path, tabData.path));
      if (isFileTab(existing)) {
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
      diskContent: tabData.path ? tabData.content : undefined,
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
        ? state.tabs.find((tab) => samePath(tab.path, tabData.path))
        : undefined;
      if (isFileTab(existing)) {
        return activate ? { activeTabId: existing.id } : state;
      }

      const restored: FileTab = {
        ...tabData,
        diskContent: tabData.path ? tabData.content : undefined,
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
    const { tabs, activeTabId, terminalSidebarVisible } = get();
    const index = tabs.findIndex((tab) => tab.id === id);
    if (index === -1) return;
    const remaining = tabs.filter((tab) => tab.id !== id);
    set({
      tabs: remaining,
      terminalSidebarVisible: activeTabId !== id && terminalSidebarVisible,
      activeTabId: activeTabId === id
        ? (remaining[index] ?? remaining[index - 1])?.id ?? null
        : activeTabId,
    });
    saveSession(get());
  },

  setActiveTab: (id) => {
    const { tabs, activeTabId } = get();
    if (id === activeTabId || !tabs.some((tab) => tab.id === id)) return;
    set({ activeTabId: id, terminalSidebarVisible: false });
    saveSession(get());
  },

  updateContent: (id, content) => {
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        isFileTab(tab) && tab.id === id ? { ...tab, content, isDirty: true, savedAt: undefined } : tab
      ),
    }));
  },

  markSaved: (id, written, path?) => {
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        isFileTab(tab) && tab.id === id
          ? {
              ...tab,
              diskContent: written,
              isDirty: tab.content !== written,
              savedAt: tab.content === written ? Date.now() : undefined,
              saveError: undefined,
              isMissing: false,
              ...(path ? { path, name: path.split(/[\\/]/).pop() || tab.name, language: detectLanguage(path) } : {}),
            }
          : tab
      ),
    }));
    saveSession(get());
  },

  setSaveError: (id, reason) => {
    set((state) => ({
      tabs: state.tabs.map((tab) => isFileTab(tab) && tab.id === id
        ? { ...tab, savedAt: undefined, saveError: reason }
        : tab),
    }));
  },

  updateCursor: (id, line, col) => {
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        isFileTab(tab) && tab.id === id ? { ...tab, cursorLine: line, cursorCol: col } : tab
      ),
    }));
  },

  setLanguage: (id, language) => {
    set((state) => ({
      tabs: state.tabs.map((tab) =>
        isFileTab(tab) && tab.id === id ? { ...tab, language } : tab
      ),
    }));
    saveSession(get());
  },

  setMissingFiles: (results) => {
    const missingById = new Map(results.map(({ id, isMissing }) => [id, isMissing]));
    set((state) => ({
      tabs: state.tabs.map((tab) => {
        const isMissing = missingById.get(tab.id);
        return !isFileTab(tab) || isMissing === undefined || isMissing === tab.isMissing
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
        isFileTab(tab) && tab.id === id && tab.path === null ? { ...tab, name } : tab
      )),
    }));
    saveSession(get());
  },

  openFolder: (path, tree) => {
    set((state) => ({
      folderPath: path,
      folderTree: tree,
      folderTreeVersion: state.folderTreeVersion + 1,
      sidebarVisible: true,
      terminalSidebarVisible: state.tabs.find(t => t.id === state.activeTabId)?.kind === 'terminal',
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
    set((state) => state.tabs.find(t => t.id === state.activeTabId)?.kind === 'terminal'
      ? { terminalSidebarVisible: !state.terminalSidebarVisible }
      : { sidebarVisible: !state.sidebarVisible });
  },

  getFileTab: (id) => {
    const tab = get().tabs.find(t => t.id === id);
    return isFileTab(tab) ? tab : undefined;
  },
  getActiveTab: () => {
    const { activeTabId, getFileTab } = get();
    return activeTabId ? getFileTab(activeTabId) : undefined;
  },
}));
