import { useEffect, useState, useCallback, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen, emit } from '@tauri-apps/api/event';
import { message } from '@tauri-apps/plugin-dialog';
import { useEditorStore, saveSession } from './store/editorStore';
import { useSettingsStore } from './store/settingsStore';
import { restoreCriticalSession, restoreRemainingSession } from './utils/sessionRestore';
import { getLanguageName, loadLanguage } from './utils/languages';
import { setBootStatus } from './utils/boot';
import BootScreen from './components/BootScreen';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { syncMenuShortcuts } from './utils/shortcuts';
import { detectLanguage } from './utils/languages';
import { detectPastedFile, isEditablePasteTarget, pastedUntitledName } from './utils/pasteToFile';
import { createUntitledName } from './utils/untitledName';
import { createAsyncListenerRegistry } from './utils/asyncListenerRegistry';
import { openSystemPaths } from './utils/systemOpenFiles';
import {
  pickFileToOpen,
  pickFileToSave,
  openFile,
  saveFile,
  createFile,
  pickFolder,
  listDirectory,
  getFileInfo,
  ensureDefaultFolder,
  fileExists,
  renamePath,
} from './utils/fileOps';
import { generateFilenameSuggestion } from './ai/generateFilename';
import { createAutoFilenameCoordinator } from './ai/autoRename';
import { pathMutationCoordinator } from './ai/pathMutationCoordinator';
import { useAiCatalogStore } from './ai/catalogStore';
import TabBar from './components/TabBar';
import Toolbar from './components/Toolbar';
import Editor from './components/Editor';
import StatusBar from './components/StatusBar';
import WelcomeScreen from './components/WelcomeScreen';
import FileTree from './components/FileTree';
import Settings from './components/Settings';
import GlobalSearch from './components/GlobalSearch';
import CommandPalette from './components/CommandPalette';
import DefaultFolderDialog from './components/DefaultFolderDialog';
import NewFileDialog from './components/NewFileDialog';
import SaveChangesDialog from './components/SaveChangesDialog';
import MarkdownOutline from './components/MarkdownOutline';
import MarkdownSidebarModeToggle from './components/MarkdownSidebarModeToggle';
import AiVaultDialog from './components/AiVaultDialog';
import { loadAiVaultStatus } from './ai/vaultStore';
import { applyTheme, getStoredTheme, setStoredTheme, type ThemeMode } from './theme/tokens';

// Module-level guard so the one-time startup sequence is not run twice under
// React StrictMode.
let startupStarted = false;

const SIDEBAR_MIN_WIDTH = 150;
const SIDEBAR_MAX_WIDTH = 500;
const SIDEBAR_DEFAULT_WIDTH = 240;

function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return SIDEBAR_DEFAULT_WIDTH;
  return Math.max(SIDEBAR_MIN_WIDTH, Math.min(SIDEBAR_MAX_WIDTH, width));
}

/**
 * 解析默认工作目录：优先使用已配置的值；未配置时回退到用户主目录下的
 * `binbot_editor`（自动创建），并将其持久化为默认值。始终保证默认工作目录已设置。
 * 无法获取/创建时返回 null。
 */
async function prepareDefaultFolder(): Promise<string | null> {
  const configured = useSettingsStore.getState().settings.defaultFolder;
  if (configured) return configured;
  try {
    const path = await ensureDefaultFolder();
    useSettingsStore.getState().updateSetting('defaultFolder', path);
    return path;
  } catch (e) {
    console.error('Failed to prepare default folder:', e);
    return null;
  }
}

function App() {
  const tabs = useEditorStore((s) => s.tabs);
  const addTab = useEditorStore((s) => s.addTab);
  const closeTab = useEditorStore((s) => s.closeTab);
  const markSaved = useEditorStore((s) => s.markSaved);
  const renameOpenPaths = useEditorStore((s) => s.renameOpenPaths);
  const refreshFolderTree = useEditorStore((s) => s.refreshFolderTree);
  const openFolderState = useEditorStore((s) => s.openFolder);
  const folderPath = useEditorStore((s) => s.folderPath);
  const folderTree = useEditorStore((s) => s.folderTree);
  const sidebarVisible = useEditorStore((s) => s.sidebarVisible);
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const activeTab = tabs.find((tab) => tab.id === activeTabId);
  const activeIsMarkdown = activeTab?.language === 'markdown';
  const globalSearchOpen = useEditorStore((s) => s.globalSearchOpen);
  const openGlobalSearch = useEditorStore((s) => s.openGlobalSearch);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [bootReady, setBootReady] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => getStoredTheme());
  const [bootLayerGone, setBootLayerGone] = useState(false);

  useEffect(() => {
    if (!bootReady) return;
    const timer = window.setTimeout(() => setBootLayerGone(true), 180);
    return () => window.clearTimeout(timer);
  }, [bootReady]);

  useEffect(() => {
    applyTheme(theme);
    setStoredTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  }, []);

  const autoSave = useSettingsStore((s) => s.settings.autoSave);
  const uiFontSize = useSettingsStore((s) => s.settings.uiFontSize);
  const uiFontFamily = useSettingsStore((s) => s.settings.uiFontFamily);
  const showHidden = useSettingsStore((s) => s.settings.showHidden);
  const updateSetting = useSettingsStore((s) => s.updateSetting);
  const settingsOpen = useSettingsStore((s) => s.isOpen);

  useEffect(() => {
    void loadAiVaultStatus();
  }, []);

  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = localStorage.getItem('sidebarWidth');
    return clampSidebarWidth(saved ? Number(saved) : SIDEBAR_DEFAULT_WIDTH);
  });
  const [markdownSidebarMode, setMarkdownSidebarMode] = useState<'files' | 'outline'>(() => {
    const saved = localStorage.getItem('markdownSidebarMode');
    return saved === 'files' ? 'files' : 'outline';
  });
  const effectiveSidebarMode = activeIsMarkdown ? markdownSidebarMode : 'files';
  const shouldShowSidebar = sidebarVisible && (activeIsMarkdown || Boolean(folderPath && folderTree?.length));
  const isResizing = useRef(false);
  const isFocusSyncing = useRef(false);
  const startupReady = useRef<Promise<void>>(Promise.resolve());
  const autoFilenameCoordinator = useRef<ReturnType<typeof createAutoFilenameCoordinator> | null>(null);
  if (!autoFilenameCoordinator.current) {
    autoFilenameCoordinator.current = createAutoFilenameCoordinator({
      pathMutations: pathMutationCoordinator,
      getSettings: () => {
        const catalog = useAiCatalogStore.getState();
        const settings = useSettingsStore.getState().settings;
        const providerId = settings.aiProviderId;
        const modelId = settings.aiModelByProvider[providerId] ?? '';
        return {
          enabled: catalog.status === 'ready' && settings.aiAutoFilename,
          providerId,
          modelId,
          maxChars: settings.aiFilenameMaxChars,
        };
      },
      isSelectionCurrent: (providerId, modelId) => {
        const { aiProviderId, aiModelByProvider } = useSettingsStore.getState().settings;
        return aiProviderId === providerId && aiModelByProvider[providerId] === modelId;
      },
      getTab: (tabId) => useEditorStore.getState().tabs.find(
        (tab) => tab.id === tabId,
      ),
      generateFilenameSuggestion,
      fileExists,
      renamePath,
      renameOpenPaths,
      getOpenedFolder: () => useEditorStore.getState().folderPath,
      getShowHidden: () => useSettingsStore.getState().settings.showHidden,
      listDirectory,
      refreshFolderTree,
      notify: (text, error) => {
        console.error(text, error);
        void message(text, { kind: 'warning' });
      },
    });
  }

  // 默认工作目录引导弹窗（首次启动且未设置默认目录时显示）
  const [defaultFolderGuideOpen, setDefaultFolderGuideOpen] = useState(false);

  // 无路径标签首次保存时，使用应用内的新建文件弹窗选择名称、语言与目录。
  const [pendingNewFileSave, setPendingNewFileSave] = useState<{
    tabId: string;
    defaultDir: string | null;
    closeAfterSave?: boolean;
  } | null>(null);
  const pendingNewFileSaveTab = pendingNewFileSave
    ? tabs.find((tab) => tab.id === pendingNewFileSave.tabId && !tab.path)
    : undefined;

  // 所有标签关闭入口共享同一确认队列，避免批量关闭绕过未保存提示。
  const [pendingCloseTabIds, setPendingCloseTabIds] = useState<string[]>([]);
  const [savingClosingTab, setSavingClosingTab] = useState(false);
  const [closeSaveError, setCloseSaveError] = useState<string | null>(null);
  const pendingCloseTab = pendingCloseTabIds.length > 0
    ? tabs.find((tab) => tab.id === pendingCloseTabIds[0])
    : undefined;

  // ---- File drop state ----
  const [isDragging, setIsDragging] = useState(false);
  const dragCounterRef = useRef(0);

  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizing.current = true;
    const startX = e.clientX;
    const startWidth = sidebarWidth;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMouseMove = (ev: MouseEvent) => {
      if (!isResizing.current) return;
      setSidebarWidth(clampSidebarWidth(startWidth + (ev.clientX - startX)));
    };
    const onMouseUp = () => {
      isResizing.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      setSidebarWidth((w) => {
        localStorage.setItem('sidebarWidth', String(w));
        return w;
      });
    };
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }, [sidebarWidth]);

  const handleResizeReset = useCallback(() => {
    setSidebarWidth(SIDEBAR_DEFAULT_WIDTH);
    localStorage.setItem('sidebarWidth', String(SIDEBAR_DEFAULT_WIDTH));
  }, []);

  const handleMarkdownSidebarMode = useCallback((mode: 'files' | 'outline') => {
    setMarkdownSidebarMode(mode);
    localStorage.setItem('markdownSidebarMode', mode);
    const { sidebarVisible, toggleSidebar } = useEditorStore.getState();
    if (!sidebarVisible) toggleSidebar();
  }, []);

  // ---- File drop handlers ----
  const isFileDrag = (event: React.DragEvent<HTMLDivElement>) => event.dataTransfer.types.includes('Files');

  const handleDragEnter = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounterRef.current = 0;

    const files = Array.from(e.dataTransfer.files);
    for (const file of files) {
      // Skip directories (kind may be empty string for dirs on some systems)
      if (!file.type && file.size === 0) continue;
      try {
        const content = await file.text();
        const language = detectLanguage(file.name, content);
        addTab({ name: file.name, path: null, content, language });
      } catch (err) {
        console.error(`Failed to read dropped file "${file.name}":`, err);
      }
    }
  }, [addTab]);

  useKeyboardShortcuts();

  // 命令面板：⌘K / Ctrl+K 切换（捕获阶段，先于 CodeMirror 处理）。
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey)
        && !event.shiftKey
        && !event.altKey
        && event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault();
        event.stopPropagation();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  // 启动时将用户自定义的（菜单类）快捷键同步到原生菜单，
  // 覆盖 Rust 启动时构建的默认加速键。
  useEffect(() => {
    syncMenuShortcuts(useSettingsStore.getState().settings.shortcuts);
  }, []);

  // On non-editable app surfaces, open recognized source as an unsaved file.
  // Editable controls and CodeMirror keep their native paste behavior.
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      if (isEditablePasteTarget(event.target)) return;

      const text = event.clipboardData?.getData('text/plain') ?? '';
      const detected = detectPastedFile(text);
      if (!detected) return;

      event.preventDefault();
      addTab({ name: pastedUntitledName(createUntitledName(), detected.language), path: null, content: text, language: detected.language });
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [addTab]);

  // Notify the Rust backend that the UI has finished rendering.
  // This triggers the window to become visible, avoiding the transparent
  // shell flash on startup. Runs only once after the first paint.
  useEffect(() => {
    // Guard against React StrictMode double-invocation in dev.
    if (startupStarted) return;
    startupStarted = true;
    void useAiCatalogStore.getState().load();

    startupReady.current = (async () => {
      setBootStatus('正在初始化应用…');

      setBootStatus('正在恢复活动文件…');
      const criticalSession = await restoreCriticalSession();

      const activeLanguage = criticalSession.activeLanguage;
      if (activeLanguage) {
        setBootStatus(`正在加载 ${getLanguageName(activeLanguage)} 语法…`);
        await loadLanguage(activeLanguage);
      }

      setBootStatus('正在打开工作目录…');
      const hidden = useSettingsStore.getState().settings.showHidden;
      const target = criticalSession.folderPath ?? await prepareDefaultFolder();
      if (target) {
        try {
          const tree = await listDirectory(target, hidden);
          useEditorStore.getState().restoreFolder(target, tree);
        } catch {
          try {
            const recreated = await ensureDefaultFolder();
            useSettingsStore.getState().updateSetting('defaultFolder', recreated);
            const tree = await listDirectory(recreated, hidden);
            useEditorStore.getState().restoreFolder(recreated, tree);
          } catch {
            setDefaultFolderGuideOpen(true);
          }
        }
      } else {
        setDefaultFolderGuideOpen(true);
      }

      setBootStatus('就绪');
      await emit('app-ready', {});
      setBootReady(true);

      // Non-active files are deliberately outside the startup critical path.
      await restoreRemainingSession(criticalSession);
    })();
  }, []);

  // 窗口关闭前做一次最终保存（含最新光标与内容状态）。
  useEffect(() => {
    const handleBeforeUnload = () => {
      saveSession(useEditorStore.getState());
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // 应用重新获得焦点时，检查所有已打开的磁盘文件是否仍然存在。
  useEffect(() => {
    let disposed = false;

    const handleFocus = async () => {
      if (isFocusSyncing.current) return;
      isFocusSyncing.current = true;

      try {
        const { tabs: currentTabs, setMissingFiles } = useEditorStore.getState();
        const diskTabs = currentTabs.filter((tab) => Boolean(tab.path));
        const results = await Promise.all(
          diskTabs.map(async (tab) => {
            try {
              return { id: tab.id, isMissing: !(await fileExists(tab.path!)) };
            } catch (err) {
              console.error(`Failed to check file existence: ${tab.path}`, err);
              return null;
            }
          }),
        );

        if (disposed) return;

        const fileResults = results.filter(
          (result): result is { id: string; isMissing: boolean } => result !== null,
        );
        const missingIds = new Set(
          fileResults.filter((result) => result.isMissing).map((result) => result.id),
        );
        const newlyMissingTabs = currentTabs.filter(
          (tab) => missingIds.has(tab.id) && !tab.isMissing,
        );
        setMissingFiles(fileResults);

        if (newlyMissingTabs.length === 0) return;

        const currentFolder = useEditorStore.getState().folderPath;
        if (currentFolder) {
          try {
            const showHidden = useSettingsStore.getState().settings.showHidden;
            const tree = await listDirectory(currentFolder, showHidden);
            if (!disposed && useEditorStore.getState().folderPath === currentFolder) {
              useEditorStore.getState().refreshFolderTree(tree);
            }
          } catch (err) {
            console.error('Failed to refresh folder tree:', err);
          }
        }

        if (!disposed) {
          await message(
            `以下文件已在文件系统中被删除：\n${newlyMissingTabs.map((tab) => `• ${tab.name}`).join('\n')}`,
            { title: '文件已删除', kind: 'warning' },
          );
        }
      } finally {
        isFocusSyncing.current = false;
      }
    };

    window.addEventListener('focus', handleFocus);
    return () => {
      disposed = true;
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  // Sync UI font CSS variables onto :root
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--ui-font-size', `${uiFontSize}px`);
    root.style.setProperty('--ui-font-family', uiFontFamily);
  }, [uiFontSize, uiFontFamily]);

  // 自动保存：内容变更后按设置的延迟去抖写盘（仅对已有路径且未保存的文件生效）。
  useEffect(() => {
    if (autoSave === 'off') return;
    const tab = useEditorStore.getState().getActiveTab();
    if (!tab || !tab.isDirty || !tab.path || tab.isMissing) return;
    const delay = autoSave === '1s' ? 1000 : 5000;
    const timer = setTimeout(async () => {
      const t = useEditorStore.getState().getActiveTab();
      if (t && t.isDirty && t.path && !t.isMissing) {
        await pathMutationCoordinator.write(t.path, t.content, saveFile);
        const current = useEditorStore.getState().tabs.find((tab) => tab.id === t.id);
        if (!current || current.path !== t.path || current.content !== t.content) return;
        markSaved(t.id);
        void autoFilenameCoordinator.current?.afterSuccessfulSave({
          tabId: t.id,
          path: t.path,
          name: t.name,
          content: t.content,
          language: t.language,
        });
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [tabs, activeTabId, autoSave, markSaved]);

  // ---- Menu action handlers ----
  const handleNewFile = () => {
    addTab({ name: createUntitledName(), path: null, content: '', language: 'plaintext' });
  };

  const handleOpenFile = async () => {
    const path = await pickFileToOpen();
    if (!path) return;
    const fileData = await openFile(path);
    addTab(fileData);
  };

  const handleOpenFolder = async () => {
    const path = await pickFolder();
    if (!path) return;
    try {
      const tree = await listDirectory(path, showHidden);
      openFolderState(path, tree);
    } catch (err) {
      console.error('Failed to open folder:', err);
    }
  };

  // 切换侧边栏：若当前没有打开文件夹，则打开默认工作目录（未配置时回退到 ~/binbot_editor）。
  const handleToggleSidebar = async () => {
    const state = useEditorStore.getState();
    const currentTab = state.tabs.find((tab) => tab.id === state.activeTabId);
    if (currentTab?.language === 'markdown') {
      state.toggleSidebar();
      return;
    }
    const { folderPath: currentFolder, toggleSidebar } = state;
    if (!currentFolder) {
      const target = await prepareDefaultFolder();
      if (target) {
        try {
          const tree = await listDirectory(target, showHidden);
          openFolderState(target, tree); // openFolder 会同时将侧边栏置为可见
          return;
        } catch {
          // 默认目录已失效（被删除/移动），回退到引导用户重新选择。
          setDefaultFolderGuideOpen(true);
          return;
        }
      }
      setDefaultFolderGuideOpen(true);
      return;
    }
    toggleSidebar();
  };

  // 引导弹窗：选择并保存默认工作目录，同时立即打开。
  const handleSelectDefaultFolder = async () => {
    const path = await pickFolder();
    if (!path) return; // 用户取消选择，保持弹窗以便重试
    updateSetting('defaultFolder', path);
    try {
      const tree = await listDirectory(path, showHidden);
      openFolderState(path, tree);
    } catch (err) {
      console.error('Failed to open default folder:', err);
    }
    setDefaultFolderGuideOpen(false);
  };

  const completePendingTabClose = (tabId: string) => {
    const remainingIds = pendingCloseTabIds.filter((id) => id !== tabId);
    closeTab(tabId);
    setPendingCloseTabIds(remainingIds);
    setSavingClosingTab(false);
    setCloseSaveError(null);
    if (remainingIds[0] && useEditorStore.getState().tabs.some((tab) => tab.id === remainingIds[0])) {
      useEditorStore.getState().setActiveTab(remainingIds[0]);
    }
  };

  const requestCloseTabs = (tabIds: string[]) => {
    const uniqueIds = [...new Set(tabIds)];
    const requestedTabs = useEditorStore.getState().tabs.filter((tab) => uniqueIds.includes(tab.id));
    const tabsNeedingConfirmation = requestedTabs.filter((tab) => !tab.path || tab.isDirty);

    requestedTabs
      .filter((tab) => tab.path && !tab.isDirty)
      .forEach((tab) => closeTab(tab.id));

    const confirmationIds = tabsNeedingConfirmation.map((tab) => tab.id);
    setPendingCloseTabIds(confirmationIds);
    setCloseSaveError(null);
    if (confirmationIds[0]) useEditorStore.getState().setActiveTab(confirmationIds[0]);
  };

  const handleSaveBeforeClose = async () => {
    const tab = pendingCloseTab;
    if (!tab || savingClosingTab) return;
    setSavingClosingTab(true);
    setCloseSaveError(null);

    try {
      if (!tab.path) {
        const defaultDir = useEditorStore.getState().folderPath ?? await prepareDefaultFolder();
        setPendingNewFileSave({ tabId: tab.id, defaultDir, closeAfterSave: true });
        return;
      }

      await pathMutationCoordinator.write(tab.path, tab.content, saveFile);
      markSaved(tab.id);
      completePendingTabClose(tab.id);
    } catch (error) {
      setCloseSaveError(error instanceof Error ? error.message : String(error));
    } finally {
      setSavingClosingTab(false);
    }
  };

  const handleSaveFile = async () => {
    const tab = useEditorStore.getState().getActiveTab();
    if (!tab) return;
    if (tab.path) {
      await pathMutationCoordinator.write(tab.path, tab.content, saveFile);
      markSaved(tab.id);
      void autoFilenameCoordinator.current?.afterSuccessfulSave({
        tabId: tab.id,
        path: tab.path,
        name: tab.name,
        content: tab.content,
        language: tab.language,
      });
    } else {
      const defaultDir = useEditorStore.getState().folderPath ?? await prepareDefaultFolder();
      setPendingNewFileSave({ tabId: tab.id, defaultDir });
    }
  };

  const handleNewFileSaveConfirm = async (
    name: string,
    language: string,
    dir: string | null,
  ) => {
    if (!pendingNewFileSave || !dir) return;
    const tab = useEditorStore.getState().tabs.find(
      (candidate) => candidate.id === pendingNewFileSave.tabId && !candidate.path,
    );
    if (!tab) {
      setPendingNewFileSave(null);
      return;
    }

    const path = `${dir.replace(/[\\/]$/, '')}/${name}`;
    try {
      await pathMutationCoordinator.create(path, (currentPath) => createFile(currentPath, tab.content));
      markSaved(tab.id, path);
      const closeAfterSave = pendingNewFileSave.closeAfterSave === true;
      setPendingNewFileSave(null);
      if (closeAfterSave) completePendingTabClose(tab.id);

      const openedFolder = useEditorStore.getState().folderPath;
      if (openedFolder && (path === openedFolder || path.startsWith(`${openedFolder.replace(/[\\/]$/, '')}/`))) {
        try {
          const tree = await listDirectory(openedFolder, showHidden);
          refreshFolderTree(tree);
        } catch (refreshError) {
          console.error('Saved new file but failed to refresh folder tree:', refreshError);
        }
      }

      void autoFilenameCoordinator.current?.afterSuccessfulSave({
        tabId: tab.id,
        path,
        name,
        content: tab.content,
        language,
      });
    } catch (err) {
      console.error('Failed to save new file:', err);
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes('文件已存在')) {
        throw new Error('同名文件已存在，请修改文件名后重试。');
      }
      throw new Error(message || '创建文件失败，请重试。');
    }
  };

  const handleSaveAs = async () => {
    const tab = useEditorStore.getState().getActiveTab();
    if (!tab) return;
    const path = await pickFileToSave(tab.name);
    if (!path) return;
    await pathMutationCoordinator.write(path, tab.content, saveFile);
    markSaved(tab.id, path);
    void autoFilenameCoordinator.current?.afterSuccessfulSave({
      tabId: tab.id,
      path,
      name: path.split(/[\\/]/).pop() || tab.name,
      content: tab.content,
      language: detectLanguage(path, tab.content),
    });
  };

  // ---- Open files requested by the operating system ----
  useEffect(() => {
    const listeners = createAsyncListenerRegistry();
    let active = true;

    const drainPendingFiles = async () => {
      try {
        // Session restoration creates and activates tabs. Wait for it to finish
        // so an OS-requested file remains the active tab after a cold launch.
        await startupReady.current;
        if (!active) return;
        const paths = await invoke<string[]>('take_pending_open_files');
        if (!active || paths.length === 0) return;
        await openSystemPaths(paths, {
          getPathKind: async (path) => {
            const info = await getFileInfo(path);
            return info.is_dir ? 'directory' : 'file';
          },
          openFile,
          addTab,
          openFolder: async (path) => {
            const currentShowHidden = useSettingsStore.getState().settings.showHidden;
            const tree = await listDirectory(path, currentShowHidden);
            useEditorStore.getState().openFolder(path, tree);
          },
          onError: (path, error) => {
            console.error(`Failed to open system path: ${path}`, error);
          },
        });
      } catch (error) {
        if (active) console.error('Failed to drain system-open files:', error);
      }
    };

    void listeners
      .add(listen('system-open-files', () => { void drainPendingFiles(); }))
      .then(() => { if (active) void drainPendingFiles(); })
      .catch((error) => {
        if (active) console.error('Failed to register system-open listener:', error);
      });

    return () => {
      active = false;
      listeners.dispose();
    };
  }, [addTab]);

  // ---- Register Tauri menu event listeners ----
  useEffect(() => {
    const listeners = createAsyncListenerRegistry();

    void Promise.all([
      listeners.add(listen('menu-new-file', () => handleNewFile())),
      listeners.add(listen('menu-open-file', () => handleOpenFile())),
      listeners.add(listen('menu-open-folder', () => handleOpenFolder())),
      listeners.add(listen('menu-save-file', () => handleSaveFile())),
      listeners.add(listen('menu-save-as', () => handleSaveAs())),
      listeners.add(listen('menu-close-tab', () => {
        const activeId = useEditorStore.getState().activeTabId;
        if (activeId) requestCloseTabs([activeId]);
      })),
      listeners.add(listen('menu-find-in-files', () => openGlobalSearch())),
      listeners.add(listen('menu-settings', () => useSettingsStore.getState().openSettings())),
    ]).catch((error) => {
      console.error('Failed to register Tauri menu listeners:', error);
    });

    return () => listeners.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!bootReady) {
    return <BootScreen />;
  }

  return (
    <div
      className="h-screen flex flex-col bg-background text-foreground overflow-hidden relative"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* 拖拽文件覆盖层（A′：1.5px 绿虚线 + 6% 绿底 + 浮层卡片） */}
      {isDragging && (
        <div className="absolute inset-2.5 z-50 flex items-center justify-center pointer-events-none rounded-lg border-[1.5px] border-dashed border-primary bg-primary/[0.06] animate-fade-in">
          <div className="flex flex-col items-center gap-2 rounded-xl border border-input bg-card px-7 py-5 shadow-[var(--floating-shadow)] animate-dialog-in">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-primary">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V5M7 10l5-5 5 5M5 19h14" /></svg>
            </span>
            <span className="text-sm font-semibold">松开鼠标以打开文件</span>
            <span className="text-[11.5px] text-muted-foreground">支持文本、代码、Markdown 与 JSON</span>
          </div>
        </div>
      )}

      {/* 默认工作目录引导弹窗 */}
      {defaultFolderGuideOpen && (
        <DefaultFolderDialog
          onSelectFolder={handleSelectDefaultFolder}
          onSkip={() => setDefaultFolderGuideOpen(false)}
        />
      )}

      {/* 无路径文件首次保存：复用应用内的新建文件弹窗。 */}
      {!settingsOpen && pendingNewFileSave && pendingNewFileSaveTab && (
        <NewFileDialog
          key={pendingNewFileSaveTab.id}
          initialBaseName={pendingNewFileSaveTab.name.replace(/\.[^.]+$/, '')}
          initialLanguage={pendingNewFileSaveTab.language}
          defaultDir={pendingNewFileSave.defaultDir}
          sourceContent={pendingNewFileSaveTab.content}
          onConfigureAi={() => useSettingsStore.getState().openSettings('ai')}
          onConfirm={handleNewFileSaveConfirm}
          onCancel={() => setPendingNewFileSave(null)}
        />
      )}

      {pendingCloseTab && !pendingNewFileSave && (
        <SaveChangesDialog
          name={pendingCloseTab.name}
          saving={savingClosingTab}
          error={closeSaveError}
          onSave={handleSaveBeforeClose}
          onDiscard={() => completePendingTabClose(pendingCloseTab.id)}
          onCancel={() => {
            if (!savingClosingTab) {
              setPendingCloseTabIds([]);
              setCloseSaveError(null);
            }
          }}
        />
      )}

      {/* 顶部工具栏（标题栏面板，44px 与 macOS 红绿灯中心线对齐） */}
      <Toolbar
        onOpenSearch={() => setCommandPaletteOpen(true)}
        onToggleSidebar={handleToggleSidebar}
        theme={theme}
        onToggleTheme={handleToggleTheme}
      />

      <div className="flex-1 min-h-0 flex">
        {/* 侧边栏 */}
        {shouldShowSidebar && (
          <>
            {effectiveSidebarMode === 'outline' && activeTab ? (
              <MarkdownOutline
                width={sidebarWidth}
                content={activeTab.content}
                documentName={activeTab.name}
                modeToggle={activeIsMarkdown ? (
                  <MarkdownSidebarModeToggle
                    mode={markdownSidebarMode}
                    onModeChange={handleMarkdownSidebarMode}
                  />
                ) : null}
              />
            ) : (
              <FileTree
                width={sidebarWidth}
                modeToggle={activeIsMarkdown ? (
                  <MarkdownSidebarModeToggle
                    mode={markdownSidebarMode}
                    onModeChange={handleMarkdownSidebarMode}
                  />
                ) : null}
              />
            )}
            {/* 可拖拽的分隔条：1px 发丝线 + 两侧各 4px 透明命中区，双击恢复默认宽度 */}
            <div
              title="拖动调整侧边栏宽度，双击恢复默认"
              onMouseDown={handleResizeStart}
              onDoubleClick={handleResizeReset}
              className="relative shrink-0 w-px h-full cursor-col-resize bg-border hover:bg-primary active:bg-primary transition-colors duration-100"
            >
              <span aria-hidden="true" className="absolute inset-y-0 -left-1 -right-1 cursor-col-resize" />
            </div>
          </>
        )}

        {/* 主区：标签 + 画布 + 状态栏 */}
        <div className="flex-1 min-w-0 flex flex-col relative">
          {tabs.length > 0 && (
            <TabBar
              onNewFile={handleNewFile}
              onCloseTabs={requestCloseTabs}
            />
          )}

          <div className="flex-1 min-h-0 flex flex-col">
            {activeTab ? (
              <Editor theme={theme} />
            ) : (
              <WelcomeScreen
                onOpenFile={handleOpenFile}
                onOpenFolder={handleOpenFolder}
                onNewFile={handleNewFile}
                theme={theme}
              />
            )}
          </div>

          <StatusBar />
        </div>
      </div>

      {/* 设置面板（居中模态对话框，自带遮罩） */}
      {settingsOpen && <Settings theme={theme} />}

      <AiVaultDialog />

      {/* 全局搜索弹窗（fixed overlay） */}
      {globalSearchOpen && <GlobalSearch />}

      {/* 命令面板 ⌘K */}
      {commandPaletteOpen && (
        <CommandPalette
          onClose={() => setCommandPaletteOpen(false)}
          onNewFile={handleNewFile}
          onOpenFile={handleOpenFile}
          onOpenFolder={handleOpenFolder}
          onSave={handleSaveFile}
        />
      )}

      {/* 启动层：真实界面已在下方绘制，覆盖层 160ms 淡出后卸载 */}
      {!bootLayerGone && <BootScreen leaving />}
    </div>
  );
}

export default App;
