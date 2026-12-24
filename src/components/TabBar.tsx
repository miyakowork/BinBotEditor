import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X, Plus, FileWarning } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSelectionLine } from '../hooks/useSelectionLine';
import { isFileTab } from '../utils/workspaceTabs';
import { workspaceIcon } from './workspaceIcons';
import { listDirectory, renamePath, revealInFileManager } from '../utils/fileOps';
import { directoryOf, samePath } from '../utils/filePath';
import {
  getInitialTabGapIndex,
  getTabGapIndex,
  hasExceededTabDragThreshold,
  resolveTabGapDrop,
} from '../utils/tabOrder';
import { formatAccel } from '../utils/shortcuts';
import { pathMutationCoordinator, renameDestinationPath } from '../ai/pathMutationCoordinator';
import ContextMenu, { MenuItem } from './ContextMenu';
import Tooltip from './ui/Tooltip';
import FocusSafeButton from './ui/FocusSafeButton';
import FocusSafeNavigationItem from './ui/FocusSafeNavigationItem';
import RenamePathDialog from './RenamePathDialog';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import type { SplitDirection } from './TerminalPane';

interface TabBarProps {
  onNewTab: () => void;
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
  grabOffsetX: number;
  grabOffsetY: number;
  width: number;
  height: number;
  originLeft: number;
  originTop: number;
  dragging: boolean;
}

interface TabDragVisual {
  tabId: string;
  width: number;
  height: number;
  x: number;
  y: number;
  gapIndex: number;
  phase: 'drag' | 'settling';
  settleX: number;
  settleY: number;
  outOfBounds: boolean;
}

const TAB_AUTOSCROLL_EDGE = 24;
const TAB_DRAG_CANCEL_MARGIN = 32;

function TerminalLabelDialog({ id, name, onClose }: { id: string; name: string; onClose: () => void }) {
  const [label, setLabel] = useState(name);
  const input = useRef<HTMLInputElement>(null);
  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent data-terminal-dialog="" initialFocus={input} className="w-[380px]">
        <form onSubmit={event => {
          event.preventDefault();
          if (!label.trim()) return;
          useEditorStore.getState().renameTerminalTab(id, label);
          onClose();
        }}>
          <div className="px-5 py-4">
            <DialogTitle className="mb-3 text-[15px] font-semibold">重命名终端标签</DialogTitle>
            <Input ref={input} aria-label="终端标签名称" className="w-full" value={label}
              onFocus={event => event.currentTarget.select()} onChange={event => setLabel(event.target.value)} />
          </div>
          <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
            <FocusSafeButton variant="outline" size="sm" onClick={onClose}>取消</FocusSafeButton>
            <FocusSafeButton variant="default" size="sm" type="submit" disabled={!label.trim()}>重命名</FocusSafeButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TabBar({ onNewTab, onCloseTabs }: TabBarProps) {
  const tabs = useEditorStore((s) => s.tabs);
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const setActiveTab = useEditorStore((s) => s.setActiveTab);
  const folderPath = useEditorStore((s) => s.folderPath);
  const refreshFolderTree = useEditorStore((s) => s.refreshFolderTree);
  const renameOpenPaths = useEditorStore((s) => s.renameOpenPaths);
  const reorderTab = useEditorStore((s) => s.reorderTab);

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [pendingRename, setPendingRename] = useState<{ tabId: string; path: string; name: string } | null>(null);
  const [terminalLabel, setTerminalLabel] = useState<{ id: string; name: string } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [dragVisual, setDragVisual] = useState<TabDragVisual | null>(null);
  const pointerDragRef = useRef<TabPointerDrag | null>(null);
  const tabBarRef = useRef<HTMLDivElement>(null);
  const tabListRef = useRef<HTMLDivElement>(null);
  const gapRef = useRef<HTMLDivElement>(null);
  const settleTimerRef = useRef<number | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);
  const pointerPosRef = useRef({ x: 0, y: 0 });
  const layoutRectsRef = useRef<Map<string, DOMRect>>(new Map());
  const layoutKeyRef = useRef('');
  const cancelDragRef = useRef<() => void>(() => undefined);

  // A launcher can become a longer title without changing its id.
  const activeName = tabs.find(tab => tab.id === activeTabId)?.name;
  useLayoutEffect(() => {
    if (pointerDragRef.current?.dragging) return;
    tabListRef.current?.querySelector('[role="tab"][aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [activeTabId, activeName]);

  const activeLine = useSelectionLine(dragVisual ? null : activeTabId);

  const stopAutoScroll = () => {
    if (autoScrollRafRef.current !== null) {
      cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
  };

  const clearSettleTimer = () => {
    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
  };

  const scheduleSettle = (targetX: number, targetY: number) => {
    clearSettleTimer();
    setDragVisual((prev) => (
      prev ? { ...prev, phase: 'settling', settleX: targetX, settleY: targetY, outOfBounds: false } : null
    ));
    settleTimerRef.current = window.setTimeout(() => {
      settleTimerRef.current = null;
      setDragVisual(null);
    }, 170);
  };

  const computeGapIndex = (clientX: number): number => {
    const list = tabListRef.current;
    if (!list) return 0;
    const rects = Array.from(list.querySelectorAll<HTMLElement>('[data-tab-id]')).map((element) => {
      const rect = element.getBoundingClientRect();
      return { left: rect.left, width: rect.width };
    });
    return getTabGapIndex(clientX, rects);
  };

  const isPointerOutsideBar = (clientY: number): boolean => {
    const bar = tabBarRef.current;
    if (!bar) return false;
    const rect = bar.getBoundingClientRect();
    return clientY < rect.top - TAB_DRAG_CANCEL_MARGIN || clientY > rect.bottom + TAB_DRAG_CANCEL_MARGIN;
  };

  const updateDragFromPointer = (clientX: number, clientY: number) => {
    const drag = pointerDragRef.current;
    if (!drag?.dragging) return;
    pointerPosRef.current = { x: clientX, y: clientY };
    const gapIndex = computeGapIndex(clientX);
    const outOfBounds = isPointerOutsideBar(clientY);
    const x = clientX - drag.grabOffsetX;
    const y = clientY - drag.grabOffsetY;
    setDragVisual((prev) => {
      if (!prev || prev.phase !== 'drag') return prev;
      if (prev.x === x && prev.y === y && prev.gapIndex === gapIndex && prev.outOfBounds === outOfBounds) {
        return prev;
      }
      return { ...prev, x, y, gapIndex, outOfBounds };
    });
  };

  const updateAutoScroll = (clientX: number) => {
    const list = tabListRef.current;
    if (!list) return;
    const rect = list.getBoundingClientRect();
    const maxScroll = Math.max(0, list.scrollWidth - list.clientWidth);
    const nearLeft = list.scrollLeft > 0 && clientX < rect.left + TAB_AUTOSCROLL_EDGE;
    const nearRight = list.scrollLeft < maxScroll && clientX > rect.right - TAB_AUTOSCROLL_EDGE;
    if (!nearLeft && !nearRight) {
      stopAutoScroll();
      return;
    }
    if (autoScrollRafRef.current !== null) return;

    const step = () => {
      autoScrollRafRef.current = null;
      const drag = pointerDragRef.current;
      const el = tabListRef.current;
      if (!drag?.dragging || !el) return;
      const bounds = el.getBoundingClientRect();
      const { x, y } = pointerPosRef.current;
      const limit = Math.max(0, el.scrollWidth - el.clientWidth);
      let delta = 0;
      if (x < bounds.left + TAB_AUTOSCROLL_EDGE) {
        delta = -Math.ceil(((bounds.left + TAB_AUTOSCROLL_EDGE - x) / TAB_AUTOSCROLL_EDGE) * 12);
      } else if (x > bounds.right - TAB_AUTOSCROLL_EDGE) {
        delta = Math.ceil(((x - (bounds.right - TAB_AUTOSCROLL_EDGE)) / TAB_AUTOSCROLL_EDGE) * 12);
      }
      if (delta === 0) return;
      const before = el.scrollLeft;
      el.scrollLeft = Math.max(0, Math.min(limit, before + delta));
      if (el.scrollLeft !== before) {
        updateDragFromPointer(x, y);
        autoScrollRafRef.current = requestAnimationFrame(step);
      }
    };
    autoScrollRafRef.current = requestAnimationFrame(step);
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>, tabId: string) => {
    if (event.button !== 0) return;
    const tabElement = event.currentTarget.closest<HTMLElement>('[data-tab-id]');
    const rect = tabElement?.getBoundingClientRect();
    if (!rect) return;
    clearSettleTimer();
    setDragVisual(null);
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerDragRef.current = {
      pointerId: event.pointerId,
      tabId,
      startX: event.clientX,
      startY: event.clientY,
      grabOffsetX: event.clientX - rect.left,
      grabOffsetY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      originLeft: rect.left,
      originTop: rect.top,
      dragging: false,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = pointerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.dragging) {
      if (!hasExceededTabDragThreshold(drag.startX, drag.startY, event.clientX, event.clientY)) return;
      drag.dragging = true;
      try {
        tabBarRef.current?.setPointerCapture(event.pointerId);
      } catch {
        /* capture transfer is best-effort; events still bubble to the tab bar */
      }
      document.body.style.cursor = 'grabbing';
      setDragVisual({
        tabId: drag.tabId,
        width: drag.width,
        height: drag.height,
        x: event.clientX - drag.grabOffsetX,
        y: event.clientY - drag.grabOffsetY,
        gapIndex: getInitialTabGapIndex(tabs, drag.tabId),
        phase: 'drag',
        settleX: 0,
        settleY: 0,
        outOfBounds: false,
      });
    }
    event.preventDefault();
    updateDragFromPointer(event.clientX, event.clientY);
    updateAutoScroll(event.clientX);
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = pointerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    pointerDragRef.current = null;
    if (!drag.dragging) return;

    event.preventDefault();
    stopAutoScroll();
    document.body.style.cursor = '';
    if (tabBarRef.current?.hasPointerCapture(event.pointerId)) {
      tabBarRef.current.releasePointerCapture(event.pointerId);
    }
    const remainingIds = tabs.filter((tab) => tab.id !== drag.tabId).map((tab) => tab.id);
    const drop = isPointerOutsideBar(event.clientY)
      ? null
      : resolveTabGapDrop(remainingIds, computeGapIndex(event.clientX));
    if (drop) {
      const gapRect = gapRef.current?.getBoundingClientRect();
      reorderTab(drag.tabId, drop.targetId, drop.placement);
      scheduleSettle(gapRect?.left ?? drag.originLeft, gapRect?.top ?? drag.originTop);
    } else {
      scheduleSettle(drag.originLeft, drag.originTop);
    }
  };

  const handlePointerCancel = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = pointerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    pointerDragRef.current = null;
    if (!drag.dragging) return;
    stopAutoScroll();
    document.body.style.cursor = '';
    if (tabBarRef.current?.hasPointerCapture(event.pointerId)) {
      tabBarRef.current.releasePointerCapture(event.pointerId);
    }
    scheduleSettle(drag.originLeft, drag.originTop);
  };

  cancelDragRef.current = () => {
    const drag = pointerDragRef.current;
    if (!drag?.dragging) return;
    pointerDragRef.current = null;
    stopAutoScroll();
    document.body.style.cursor = '';
    if (tabBarRef.current?.hasPointerCapture(drag.pointerId)) {
      tabBarRef.current.releasePointerCapture(drag.pointerId);
    }
    scheduleSettle(drag.originLeft, drag.originTop);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (!pointerDragRef.current?.dragging) return;
      event.preventDefault();
      cancelDragRef.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  useEffect(() => () => {
    stopAutoScroll();
    clearSettleTimer();
    document.body.style.cursor = '';
  }, []);

  const layoutKey = `${tabs.map((tab) => tab.id).join(',')}|${
    dragVisual?.phase === 'drag' ? `${dragVisual.tabId}:${dragVisual.gapIndex}` : ''
  }`;

  // FLIP：空隙变化时让其余标签用 transform 120ms 平移让位（只动 transform，不触发布局过渡）。
  useLayoutEffect(() => {
    const list = tabListRef.current;
    if (!list) return;
    const elements = Array.from(list.querySelectorAll<HTMLElement>('[data-tab-id]'));
    const current = new Map<string, DOMRect>();
    for (const element of elements) {
      const id = element.dataset.tabId;
      if (id) current.set(id, element.getBoundingClientRect());
    }
    const previous = layoutRectsRef.current;
    const changed = layoutKeyRef.current !== layoutKey;
    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (changed && !reduceMotion) {
      for (const element of elements) {
        const id = element.dataset.tabId;
        if (!id) continue;
        const before = previous.get(id);
        const after = current.get(id);
        if (!before || !after) continue;
        const dx = before.left - after.left;
        if (Math.abs(dx) > 0.5 && typeof element.animate === 'function') {
          element.animate(
            [{ transform: `translateX(${dx}px)` }, { transform: 'translateX(0)' }],
            { duration: 120, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
          );
        }
      }
    }
    layoutRectsRef.current = current;
    layoutKeyRef.current = layoutKey;
  });

  const handleContextMenu = (e: React.MouseEvent, tabId: string) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, tabId });
  };

  const buildMenuItems = (tabId: string): MenuItem[] => {
    const idx = tabs.findIndex((tab) => tab.id === tabId);
    if (idx === -1) return [];
    const targetTab = tabs[idx];
    const tabPath = targetTab.path;
    const savedTabIds = tabs.filter((tab) => tab.path && !tab.isDirty).map((tab) => tab.id);
    const closeItems: MenuItem[] = [
      { label: '关闭', shortcut: formatAccel('CmdOrCtrl+W'), onClick: () => onCloseTabs([tabId]) },
      {
        label: '关闭其他标签',
        onClick: () => onCloseTabs(tabs.filter((tab) => tab.id !== tabId).map((tab) => tab.id)),
        disabled: tabs.length <= 1,
      },
      {
        label: '关闭所有标签',
        onClick: () => onCloseTabs(tabs.map((tab) => tab.id)),
      },
      {
        label: '关闭已保存标签',
        onClick: () => onCloseTabs(savedTabIds),
        disabled: savedTabIds.length === 0,
      },
      {
        label: '关闭右侧标签',
        onClick: () => onCloseTabs(tabs.slice(idx + 1).map((tab) => tab.id)),
        disabled: idx === tabs.length - 1,
      },
    ];
    if (targetTab.kind === 'terminal') {
      const split = (direction: SplitDirection) => {
        setActiveTab(tabId);
        window.dispatchEvent(new CustomEvent('binbot-split-terminal', { detail: { tabId, direction } }));
      };
      return [
        ...closeItems,
        { label: '', separator: true },
        { label: '重命名终端标签…', onClick: () => setTerminalLabel({ id: tabId, name: targetTab.name }) },
        { label: '向右拆分', onClick: () => split('row') },
        { label: '向下拆分', onClick: () => split('column') },
      ];
    }
    if (!isFileTab(targetTab)) return closeItems;
    return [
      ...closeItems,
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
            setPendingRename({ tabId, path: tabPath, name: targetTab.name });
          }
        },
        disabled: !tabPath,
      },
      { label: '', separator: true },
      { label: '向右拆分', shortcut: formatAccel('Alt+CmdOrCtrl+2'), disabled: true },
      { label: '向下拆分', shortcut: formatAccel('Alt+CmdOrCtrl+3'), disabled: true },
      { label: '', separator: true },
      { label: '固定', disabled: true },
    ];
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
          const tree = await listDirectory(folderPath);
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
    ? directoryOf(pendingRename.path)
    : '';

  const dragTab = dragVisual?.phase === 'drag'
    ? tabs.find((tab) => tab.id === dragVisual.tabId)
    : undefined;
  const remainingTabs = dragTab ? tabs.filter((tab) => tab.id !== dragTab.id) : tabs;
  const renderedTabs: Array<{ kind: 'tab'; tab: (typeof tabs)[number] } | { kind: 'gap' }> = [];
  if (dragVisual && dragTab) {
    remainingTabs.forEach((tab, index) => {
      if (index === dragVisual.gapIndex) renderedTabs.push({ kind: 'gap' });
      renderedTabs.push({ kind: 'tab', tab });
    });
    if (dragVisual.gapIndex >= remainingTabs.length) renderedTabs.push({ kind: 'gap' });
  } else {
    for (const tab of tabs) renderedTabs.push({ kind: 'tab', tab });
  }

  const ghostTab = dragVisual ? tabs.find((tab) => tab.id === dragVisual.tabId) : undefined;
  const GhostIcon = ghostTab ? workspaceIcon(ghostTab) : null;

  return (
    <div
      ref={tabBarRef}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      className="flex items-end h-10 bg-card border-b border-border select-none px-2"
    >
      {/* 标签：直边；当前 = 与画布同底 + 顶部 2px 绿线 */}
      <div
        ref={tabListRef}
        role="tablist"
        aria-label="打开的标签页"
        className="flex items-end h-full overflow-x-auto scrollbar-none"
      >
        {renderedTabs.map((item) => {
          if (item.kind === 'gap') {
            return (
              <div
                key="__tab-gap__"
                ref={gapRef}
                data-tab-gap
                aria-hidden="true"
                style={{ width: dragVisual?.width ?? 0 }}
                className="relative h-[34px] shrink-0 rounded-t-[4px] border border-b-0 border-dashed border-input bg-foreground/[0.02] before:absolute before:left-0 before:top-[6px] before:h-[22px] before:w-0.5 before:rounded-full before:bg-primary before:shadow-[var(--glow)]"
              />
            );
          }
          const tab = item.tab;
          const isActive = tab.id === activeTabId;
          const FileIcon = workspaceIcon(tab);
          return (
            <div
              key={tab.id}
              data-tab-id={tab.id}
              onContextMenu={(e) => handleContextMenu(e, tab.id)}
              className={`group relative flex items-center h-[34px] min-w-[100px] max-w-[200px] cursor-pointer text-xs transition-colors duration-[var(--motion-base)] ease-[var(--ease-in-out)] ${
                isActive
                  ? 'bg-background text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <span
                ref={isActive ? activeLine : undefined}
                aria-hidden="true"
                className={`selection-line top-0 shadow-[inset_0_2px_0_rgb(var(--primary))] ${isActive ? '' : 'opacity-0'}`}
              />
              <FocusSafeNavigationItem
                role="tab"
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                title={isFileTab(tab) && tab.isMissing ? `文件已删除：${tab.path || tab.name}` : (tab.path || tab.name)}
                activationMode="pointerup"
                onPointerDown={(event) => handlePointerDown(event, tab.id)}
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
                {isFileTab(tab) && tab.isMissing ? (
                  <FileWarning className="shrink-0 w-3.5 h-3.5 text-destructive" />
                ) : (
                  <FileIcon className="shrink-0 w-3.5 h-3.5" />
                )}

                <span className={`truncate flex-1 ${isFileTab(tab) && tab.isMissing ? 'text-destructive' : ''}`}>
                  {tab.name}
                </span>
              </FocusSafeNavigationItem>

              {/* 关闭键：只在当前 / 悬停出现；未保存 = 7px 空心点 */}
              <Tooltip content="关闭标签">
                <FocusSafeButton
                  aria-label={`关闭 ${tab.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTabs([tab.id]);
                  }}
                  data-active={isActive}
                  className="mr-1.5 shrink-0 flex items-center justify-center w-4 h-4 rounded-[3px] transition-opacity duration-150 hover:bg-secondary opacity-0 group-hover:opacity-100 data-[active=true]:opacity-100"
                >
                  {isFileTab(tab) && tab.isDirty ? (
                    <>
                      <span className="w-[7px] h-[7px] rounded-full border-[1.5px] border-current group-hover:hidden" />
                      <X className="hidden group-hover:block w-3 h-3" />
                    </>
                  ) : (
                    <X className="w-3 h-3" />
                  )}
                </FocusSafeButton>
              </Tooltip>
            </div>
          );
        })}
      </div>

      <div className="shrink-0 flex items-center h-full">
        <Tooltip content="新建标签页">
          <FocusSafeButton
            aria-label="新建标签页"
            onClick={onNewTab}
            variant="ghost" size="icon" className="h-7 w-7"
          >
            <Plus className="w-4 h-4" />
          </FocusSafeButton>
        </Tooltip>
      </div>

      {/* Remaining draggable area */}
      <div data-tauri-drag-region className="flex-1 min-w-[40px] h-full" />

      {/* 拖动 ghost：跟随指针，松手 / 取消时 160ms 吸附回空隙或原位 */}
      {dragVisual && ghostTab && GhostIcon && (() => {
        const settling = dragVisual.phase === 'settling';
        const x = settling ? dragVisual.settleX : dragVisual.x;
        const y = settling ? dragVisual.settleY : dragVisual.y;
        return (
          <div
            aria-hidden="true"
            data-tab-ghost
            className={`pointer-events-none fixed left-0 top-0 z-50 flex items-center gap-1.5 rounded-[4px] border border-input bg-card px-3 text-xs text-foreground shadow-[var(--floating-shadow)] ${
              settling
                ? 'opacity-100 transition-transform duration-[var(--motion-panel)] ease-[var(--ease-out)]'
                : `transition-opacity duration-[var(--motion-base)] ease-[var(--ease-in-out)] ${
                  dragVisual.outOfBounds ? 'opacity-50' : 'opacity-100'
                }`
            }`}
            style={{
              width: dragVisual.width,
              height: dragVisual.height,
              transform: `translate3d(${x}px, ${y}px, 0)`,
            }}
          >
            {isFileTab(ghostTab) && ghostTab.isMissing ? (
              <FileWarning className="shrink-0 w-3.5 h-3.5 text-destructive" />
            ) : (
              <GhostIcon className="shrink-0 w-3.5 h-3.5" />
            )}
            <span className={`min-w-0 flex-1 truncate ${isFileTab(ghostTab) && ghostTab.isMissing ? 'text-destructive' : ''}`}>
              {ghostTab.name}
            </span>
            {isFileTab(ghostTab) && ghostTab.isDirty && (
              <span className="w-[7px] h-[7px] shrink-0 rounded-full border-[1.5px] border-current" />
            )}
          </div>
        );
      })()}

      {/* 右键上下文菜单 */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={buildMenuItems(contextMenu.tabId)}
          onClose={() => setContextMenu(null)}
        />
      )}
      {terminalLabel && (
        <TerminalLabelDialog {...terminalLabel} onClose={() => setTerminalLabel(null)} />
      )}
      {pendingRename && (
        <RenamePathDialog
          currentName={pendingRename.name}
          parentPath={renameParentPath}
          aiSource={{
            load: async () => {
              const currentTab = useEditorStore.getState().tabs.find((tab) => tab.id === pendingRename.tabId);
              if (!isFileTab(currentTab) || !samePath(currentTab.path, pendingRename.path)) {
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
