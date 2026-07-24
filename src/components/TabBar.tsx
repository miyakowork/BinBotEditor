import { useRef, useState } from 'react';
import { X, Plus, FileWarning, Blocks, FileCode2 } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { getFileIcon } from '../utils/fileIcons';
import { listDirectory, renamePath, revealInFileManager } from '../utils/fileOps';
import { getTabDropPlacement, hasExceededTabDragThreshold } from '../utils/tabOrder';
import type { TabDropPlacement } from '../utils/tabOrder';
import { pathMutationCoordinator, renameDestinationPath } from '../ai/pathMutationCoordinator';
import ContextMenu, { MenuItem } from './ContextMenu';
import Tooltip from './ui/Tooltip';
import FocusSafeButton from './ui/FocusSafeButton';
import FocusSafeNavigationItem from './ui/FocusSafeNavigationItem';
import RenamePathDialog from './RenamePathDialog';
import { isFileTab } from '../types';

interface TabBarProps {
  onNewFile: () => void;
  onNewTool: () => void;
  onCloseTabs: (ids: string[]) => void;
}

interface ContextMenuState {
  x: number;
  y: number;
  tabId: string;
}

interface TabPointerDrag {
  pointerId: number;
  tabId: string;
  startX: number;
  startY: number;
  dragging: boolean;
}

function TabBar({ onNewFile, onNewTool, onCloseTabs }: TabBarProps) {
  const tabs = useEditorStore((s) => s.tabs);
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const activeWorkspace = useEditorStore((s) => s.activeWorkspace);
  const setActiveWorkspace = useEditorStore((s) => s.setActiveWorkspace);
  const setActiveTab = useEditorStore((s) => s.setActiveTab);
  const folderPath = useEditorStore((s) => s.folderPath);
  const refreshFolderTree = useEditorStore((s) => s.refreshFolderTree);
  const renameOpenPaths = useEditorStore((s) => s.renameOpenPaths);
  const reorderTab = useEditorStore((s) => s.reorderTab);
  const showHidden = useSettingsStore((s) => s.settings.showHidden);
  const fileTabs = tabs.filter(isFileTab);
  const toolTabs = tabs.filter((tab) => tab.kind === 'tools');
  const workspaceTabs = activeWorkspace === 'files' ? fileTabs : toolTabs;
  const hasDirtyFiles = fileTabs.some((tab) => tab.isDirty);

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [pendingRename, setPendingRename] = useState<{ tabId: string; path: string; name: string } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ tabId: string; placement: TabDropPlacement } | null>(null);
  const pointerDragRef = useRef<TabPointerDrag | null>(null);

  const handleContextMenu = (e: React.MouseEvent, tabId: string) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, tabId });
  };

  const buildMenuItems = (tabId: string): MenuItem[] => {
    const idx = workspaceTabs.findIndex((t) => t.id === tabId);
    const hasTabsToRight = idx > -1 && idx < workspaceTabs.length - 1;
    const hasSavedTabs = workspaceTabs.some((tab) => (
      isFileTab(tab) && Boolean(tab.path) && !tab.isDirty
    ));
    const targetTab = workspaceTabs.find((t) => t.id === tabId);
    const targetFileTab = isFileTab(targetTab) ? targetTab : undefined;
    const tabPath = targetFileTab?.path ?? null;
    const workspaceLabel = activeWorkspace === 'files' ? '文件' : '工具';
    const items: MenuItem[] = [
      { label: '关闭', shortcut: '⌘W', onClick: () => onCloseTabs([tabId]) },
      {
        label: '关闭其他标签',
        onClick: () => onCloseTabs(workspaceTabs.filter((tab) => tab.id !== tabId).map((tab) => tab.id)),
        disabled: workspaceTabs.length <= 1,
      },
      {
        label: `关闭所有${workspaceLabel}标签`,
        onClick: () => onCloseTabs(workspaceTabs.map((tab) => tab.id)),
      },
    ];
    if (targetFileTab) {
      items.push({
        label: '关闭已保存标签',
        onClick: () => onCloseTabs(
          workspaceTabs
            .filter((tab) => isFileTab(tab) && Boolean(tab.path) && !tab.isDirty)
            .map((tab) => tab.id),
        ),
        disabled: !hasSavedTabs,
      });
    }
    items.push(
      {
        label: '关闭右侧标签',
        onClick: () => onCloseTabs(workspaceTabs.slice(idx + 1).map((tab) => tab.id)),
        disabled: !hasTabsToRight,
      },
    );
    if (targetFileTab) {
      items.push(
        { label: '', separator: true },
        {
          label: '在文件系统中打开',
          onClick: () => {
            if (tabPath) revealInFileManager(tabPath).catch((err) => console.error('Failed to reveal in file manager:', err));
          },
          disabled: !tabPath,
        },
        {
          label: '重命名…',
          onClick: () => {
            if (tabPath) {
              setRenameError(null);
              setPendingRename({ tabId: targetFileTab.id, path: tabPath, name: targetFileTab.name });
            }
          },
          disabled: !tabPath,
        },
      );
    }
    items.push(
      { label: '', separator: true },
      { label: '向右拆分', shortcut: '⌥⌘2', disabled: true },
      { label: '向下拆分', shortcut: '⌥⌘3', disabled: true },
      { label: '', separator: true },
      { label: '固定', disabled: true },
    );
    return items;
  };

  const clearPointerDrag = () => {
    pointerDragRef.current = null;
    setDropTarget(null);
  };

  const getPointerDropTarget = (event: React.PointerEvent<HTMLButtonElement>) => {
    const targetElement = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-tab-id]');
    const targetTabId = targetElement?.dataset.tabId;
    const draggedTab = pointerDragRef.current;
    if (!draggedTab || !targetElement || !targetTabId || targetTabId === draggedTab.tabId) {
      return null;
    }

    const bounds = targetElement.getBoundingClientRect();
    return {
      tabId: targetTabId,
      placement: getTabDropPlacement(event.clientX, bounds.left, bounds.width),
    } satisfies { tabId: string; placement: TabDropPlacement };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>, tabId: string) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerDragRef.current = {
      pointerId: event.pointerId,
      tabId,
      startX: event.clientX,
      startY: event.clientY,
      dragging: false,
    };
    setDropTarget(null);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const pointerDrag = pointerDragRef.current;
    if (!pointerDrag || pointerDrag.pointerId !== event.pointerId) return;
    if (!pointerDrag.dragging) {
      if (!hasExceededTabDragThreshold(
        pointerDrag.startX,
        pointerDrag.startY,
        event.clientX,
        event.clientY,
      )) return;
      pointerDrag.dragging = true;
    }

    setDropTarget(getPointerDropTarget(event));
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    const pointerDrag = pointerDragRef.current;
    if (!pointerDrag || pointerDrag.pointerId !== event.pointerId) return;
    const target = pointerDrag.dragging ? getPointerDropTarget(event) : null;
    pointerDragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!pointerDrag.dragging) return;
    event.preventDefault();
    if (target) reorderTab(pointerDrag.tabId, target.tabId, target.placement);
    setDropTarget(null);
  };

  const handlePointerCancel = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (pointerDragRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    clearPointerDrag();
  };

  const handleRename = async (newName: string) => {
    if (!pendingRename || renaming) return;
    if (newName === pendingRename.name) {
      setPendingRename(null);
      return;
    }

    setRenaming(true);
    setRenameError(null);
    try {
      const newPath = await pathMutationCoordinator.rename(
        pendingRename.path,
        renameDestinationPath(pendingRename.path, newName),
        (currentPath) => renamePath(currentPath, newName),
      );
      if (newPath === null) return;
      renameOpenPaths(pendingRename.path, newPath, false);
      setPendingRename(null);
      if (folderPath) {
        try {
          const tree = await listDirectory(folderPath, showHidden);
          refreshFolderTree(tree);
        } catch (refreshError) {
          console.error('Renamed path but failed to refresh folder tree:', refreshError);
        }
      }
    } catch (error) {
      setRenameError(error instanceof Error ? error.message : String(error));
    } finally {
      setRenaming(false);
    }
  };

  const renameParentPath = pendingRename
    ? pendingRename.path.replace(/[\\/][^\\/]+$/, '')
    : '';

  return (
    <div className="flex items-stretch h-9 bg-gray-100 dark:bg-[#252526] border-b border-gray-200 dark:border-[#2d2d2d] select-none transition-colors duration-200">
      <div
        role="tablist"
        aria-label="标签工作区"
        className="shrink-0 flex items-center gap-0.5 border-r border-gray-200 px-1.5 dark:border-[#363638]"
      >
        <FocusSafeNavigationItem
          role="tab"
          aria-selected={activeWorkspace === 'files'}
          title={`文件标签：${fileTabs.length} 个${hasDirtyFiles ? '，包含未保存修改' : ''}`}
          onClick={() => setActiveWorkspace('files')}
          className={`relative flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors ${
            activeWorkspace === 'files'
              ? 'bg-white text-gray-800 shadow-sm ring-1 ring-black/[0.05] dark:bg-[#353536] dark:text-gray-100 dark:ring-white/[0.06]'
              : 'text-gray-500 hover:bg-black/[0.04] hover:text-gray-700 dark:text-gray-400 dark:hover:bg-white/[0.05] dark:hover:text-gray-200'
          }`}
        >
          <FileCode2 className="h-3.5 w-3.5" />
          <span>文件</span>
          <span className="min-w-[1.1rem] rounded bg-gray-200/70 px-1 text-center text-[10px] tabular-nums text-gray-500 dark:bg-black/20 dark:text-gray-400">
            {fileTabs.length}
          </span>
          {hasDirtyFiles && (
            <span
              aria-hidden="true"
              className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500 ring-2 ring-gray-100 dark:ring-[#252526]"
            />
          )}
        </FocusSafeNavigationItem>
        <FocusSafeNavigationItem
          role="tab"
          aria-selected={activeWorkspace === 'tools'}
          title={`工具标签：${toolTabs.length} 个`}
          onClick={() => setActiveWorkspace('tools')}
          className={`flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors ${
            activeWorkspace === 'tools'
              ? 'bg-brand/10 text-brand shadow-sm ring-1 ring-brand/15 dark:bg-violet-400/10 dark:text-violet-300 dark:ring-violet-300/10'
              : 'text-gray-500 hover:bg-black/[0.04] hover:text-gray-700 dark:text-gray-400 dark:hover:bg-white/[0.05] dark:hover:text-gray-200'
          }`}
        >
          <Blocks className="h-3.5 w-3.5" />
          <span>工具</span>
          <span className="min-w-[1.1rem] rounded bg-gray-200/70 px-1 text-center text-[10px] tabular-nums text-gray-500 dark:bg-black/20 dark:text-gray-400">
            {toolTabs.length}
          </span>
        </FocusSafeNavigationItem>
      </div>

      {/* Tabs (horizontally scrollable, shrink-wrap to content) */}
      <div
        role="tablist"
        aria-label={activeWorkspace === 'files' ? '打开的文件标签' : '打开的工具标签'}
        className="flex items-stretch overflow-x-auto scrollbar-none"
      >
        {workspaceTabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const fileTab = isFileTab(tab) ? tab : undefined;
          const fileIcon = getFileIcon(tab.name);
          const FileIcon = fileTab ? fileIcon.Icon : Blocks;
          const fileIconColor = fileTab ? fileIcon.color : 'text-brand dark:text-violet-300';
          return (
            <div
              key={tab.id}
              data-tab-id={tab.id}
              onContextMenu={(e) => handleContextMenu(e, tab.id)}
              className={`group relative flex items-center h-full min-w-[100px] max-w-[200px] cursor-pointer border-r border-gray-200 dark:border-[#2d2d2d] text-xs transition-colors duration-150 ease-out after:absolute after:left-0 after:right-0 after:bottom-0 after:h-0.5 after:pointer-events-none after:bg-brand after:transition-all after:duration-200 ${
                isActive
                  ? 'bg-white dark:bg-[#1e1e1e] text-gray-900 dark:text-gray-100 after:opacity-100 after:scale-x-100'
                  : 'bg-gray-100 dark:bg-[#252526] text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-[#2a2a2b] after:opacity-0 after:scale-x-0'
              }`}
            >
              {dropTarget?.tabId === tab.id && (
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-y-1 z-20 w-0.5 rounded-full bg-brand ${
                    dropTarget.placement === 'before' ? 'left-0' : 'right-0'
                  }`}
                />
              )}
              <FocusSafeNavigationItem
                role="tab"
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                title={fileTab?.isMissing ? `文件已删除：${fileTab.path || fileTab.name}` : (fileTab?.path || tab.name)}
                activationMode="pointerup"
                onPointerDown={(event) => handlePointerDown(event, tab.id)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
                onLostPointerCapture={handlePointerCancel}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(event) => {
                  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
                  const tabList = event.currentTarget.closest('[role="tablist"]');
                  const tabButtons = Array.from(tabList?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []);
                  const currentIndex = tabButtons.indexOf(event.currentTarget);
                  if (currentIndex < 0 || tabButtons.length === 0) return;
                  event.preventDefault();
                  const nextIndex = event.key === 'Home' ? 0
                    : event.key === 'End' ? tabButtons.length - 1
                      : (currentIndex + (event.key === 'ArrowRight' ? 1 : -1) + tabButtons.length) % tabButtons.length;
                  tabButtons[nextIndex].focus({ preventScroll: true });
                  tabButtons[nextIndex].click();
                }}
                className="flex h-full min-w-0 flex-1 items-center gap-1.5 bg-transparent pl-3 pr-1.5 text-left"
              >
              {/* 文件类型彩色图标 */}
              {fileTab?.isMissing ? (
                <FileWarning className="shrink-0 w-3.5 h-3.5 text-amber-500" />
              ) : (
                <FileIcon className={`shrink-0 w-3.5 h-3.5 ${fileIconColor}`} />
              )}

              <span className={`truncate flex-1 ${fileTab?.isMissing ? 'text-amber-600 dark:text-amber-400' : ''}`}>
                {tab.name}
              </span>
              </FocusSafeNavigationItem>

              {/* Close button / dirty dot */}
              <Tooltip content="关闭标签">
                <FocusSafeButton
                  aria-label={`关闭 ${tab.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTabs([tab.id]);
                  }}
                  className="mr-2 shrink-0 flex items-center justify-center w-4 h-4 rounded transition-transform duration-100 hover:scale-110 hover:bg-gray-300 dark:hover:bg-[#3a3a3a]"
                >
                  {fileTab?.isDirty ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-brand animate-pulse-dot group-hover:hidden" />
                      <X className="hidden group-hover:block w-3 h-3" />
                    </>
                  ) : (
                    <X className="w-3 h-3 opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
                  )}
                </FocusSafeButton>
              </Tooltip>
            </div>
          );
        })}
      </div>

      {/* Context-aware new-tab button — 紧贴当前工作区标签右侧 */}
      <div className="shrink-0 flex items-center">
        <Tooltip content={activeWorkspace === 'files' ? '新建文件' : '新建工具标签'}>
          <FocusSafeButton
            aria-label={activeWorkspace === 'files' ? '新建文件' : '新建工具标签'}
            onClick={activeWorkspace === 'files' ? onNewFile : onNewTool}
            className={`flex h-full w-8 items-center justify-center transition-colors duration-150 ${
              activeWorkspace === 'files'
                ? 'text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-[#2d2d2d]'
                : 'text-brand hover:bg-brand/10 dark:text-violet-300 dark:hover:bg-violet-400/10'
            }`}
          >
            <Plus className="w-4 h-4" />
          </FocusSafeButton>
        </Tooltip>
      </div>

      {/* Remaining draggable area */}
      <div data-tauri-drag-region className="flex-1 min-w-[40px] h-full" />

      {/* 右键上下文菜单 */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={buildMenuItems(contextMenu.tabId)}
          onClose={() => setContextMenu(null)}
        />
      )}
      {pendingRename && (
        <RenamePathDialog
          currentName={pendingRename.name}
          parentPath={renameParentPath}
          aiSource={{
            load: async () => {
              const currentTab = useEditorStore.getState().tabs.find((tab) => tab.id === pendingRename.tabId);
              if (!isFileTab(currentTab) || currentTab.path !== pendingRename.path) {
                throw new Error('文件状态已变化，请重新打开重命名弹窗');
              }
              return { content: currentTab.content, language: currentTab.language };
            },
          }}
          renaming={renaming}
          error={renameError}
          onConfirm={handleRename}
          onCancel={() => {
            if (!renaming) {
              setPendingRename(null);
              setRenameError(null);
            }
          }}
        />
      )}
    </div>
  );
}

export default TabBar;
