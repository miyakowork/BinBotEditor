import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  X,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { DirEntry } from '../types';
import { deletePath, listDirectory, openFile, readFile, renamePath, revealInFileManager } from '../utils/fileOps';
import { detectLanguage } from '../utils/languages';
import { pathMutationCoordinator, renameDestinationPath } from '../ai/pathMutationCoordinator';
import { isPathAffected } from '../utils/fileTreeActions';
import { getFileIcon } from '../utils/fileIcons';
import Tooltip from './ui/Tooltip';
import FocusSafeButton from './ui/FocusSafeButton';
import FocusSafeNavigationItem from './ui/FocusSafeNavigationItem';
import ContextMenu, { MenuItem } from './ContextMenu';
import DeletePathDialog from './DeletePathDialog';
import RenamePathDialog from './RenamePathDialog';

interface SidebarStyleProps {
  fontSize: number;
  fontFamily: string;
  lineHeight: number;
  indent: number;
}

interface TreeNodeProps {
  entry: DirEntry;
  depth: number;
  style: SidebarStyleProps;
  showHidden: boolean;
  refreshVersion: number;
}

function TreeNode({ entry, depth, style, showHidden, refreshVersion }: TreeNodeProps) {
  const [expanded, setExpanded] = useState(false);
  const [children, setChildren] = useState<DirEntry[] | null>(
    entry.children && entry.children.length > 0 ? entry.children : null
  );
  const [loading, setLoading] = useState(false);
  const lastRefreshVersion = useRef(refreshVersion);
  const tabs = useEditorStore((s) => s.tabs);
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const addTab = useEditorStore((s) => s.addTab);
  const closeTab = useEditorStore((s) => s.closeTab);
  const folderPath = useEditorStore((s) => s.folderPath);
  const refreshFolderTree = useEditorStore((s) => s.refreshFolderTree);
  const renameOpenPaths = useEditorStore((s) => s.renameOpenPaths);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DirEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pendingRename, setPendingRename] = useState<DirEntry | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);

  const activeTab = tabs.find((tab) => tab.id === activeTabId);
  const isActive = !entry.is_dir && activeTab?.path === entry.path;
  const isHidden = entry.is_dir && entry.name.startsWith('.');
  const isCompact = !!entry.compact_name;
  // 紧凑包显示名（com.example.project），普通目录显示 name
  const displayName = entry.compact_name || entry.name;
  // 加载子级时使用 deep_path（紧凑链最深层），否则用 entry.path
  const loadPath = entry.deep_path || entry.path;

  // 已展开的目录在文件树刷新后重新读取子项，保留展开状态的同时移除已删除文件。
  useEffect(() => {
    if (refreshVersion === lastRefreshVersion.current) return;
    lastRefreshVersion.current = refreshVersion;
    if (!entry.is_dir || !expanded) return;

    let cancelled = false;
    setLoading(true);
    listDirectory(loadPath, showHidden)
      .then((loaded) => {
        if (!cancelled) setChildren(loaded);
      })
      .catch((err) => {
        console.error('Failed to refresh directory:', err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [entry.is_dir, expanded, loadPath, refreshVersion, showHidden]);

  const handleClick = async () => {
    if (entry.is_dir) {
      if (!expanded && children === null && !loading) {
        // 懒加载子级
        setLoading(true);
        try {
          const loaded = await listDirectory(loadPath, showHidden);
          setChildren(loaded);
        } catch (err) {
          console.error('Failed to load directory:', err);
        } finally {
          setLoading(false);
        }
      }
      setExpanded((v) => !v);
    } else {
      try {
        const fileData = await openFile(entry.path);
        addTab(fileData);
      } catch (err) {
        console.error('Failed to open file:', err);
      }
    }
  };

  const requestDelete = () => {
    setDeleteError(null);
    setPendingDelete(entry);
  };

  const requestRename = () => {
    setRenameError(null);
    setPendingRename(entry);
  };

  const handleContextMenu = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const items: MenuItem[] = [
      {
        label: '在文件管理器中显示',
        onClick: () => {
          revealInFileManager(entry.path).catch((error) => {
            console.error('Failed to reveal path in file manager:', error);
          });
        },
      },
      {
        label: '重命名…',
        onClick: requestRename,
      },
      { label: '', separator: true },
      {
        label: entry.is_dir ? '删除文件夹…' : '删除文件…',
        danger: true,
        onClick: requestDelete,
      },
    ];
    setContextMenu({ x: event.clientX, y: event.clientY, items });
  };

  const handleRename = async (newName: string) => {
    if (!pendingRename || !folderPath || renaming) return;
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
        { isDirectory: pendingRename.is_dir },
      );
      if (newPath === null) return;
      renameOpenPaths(pendingRename.path, newPath, pendingRename.is_dir);
      setPendingRename(null);
      try {
        const tree = await listDirectory(folderPath, showHidden);
        refreshFolderTree(tree);
      } catch (refreshError) {
        console.error('Renamed path but failed to refresh folder tree:', refreshError);
      }
    } catch (error) {
      setRenameError(error instanceof Error ? error.message : String(error));
    } finally {
      setRenaming(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete || !folderPath || deleting) return;
    const affectedTabs = tabs.filter((tab) => (
      tab.path !== null
      && isPathAffected(tab.path, pendingDelete.path, pendingDelete.is_dir)
    ));

    setDeleting(true);
    setDeleteError(null);
    try {
      await pathMutationCoordinator.delete(
        pendingDelete.path,
        (currentPath) => deletePath(currentPath),
      );
      affectedTabs.forEach((tab) => closeTab(tab.id));
      setPendingDelete(null);
      try {
        const tree = await listDirectory(folderPath, showHidden);
        refreshFolderTree(tree);
      } catch (refreshError) {
        console.error('Deleted path but failed to refresh folder tree:', refreshError);
      }
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : String(error));
    } finally {
      setDeleting(false);
    }
  };

  const hasUnsavedChanges = pendingDelete !== null && tabs.some((tab) => (
    tab.isDirty
    && tab.path !== null
    && isPathAffected(tab.path, pendingDelete.path, pendingDelete.is_dir)
  ));

  // 缩进：每层 sidebarIndent px，基础左内边距 8px
  const paddingLeft = 8 + depth * style.indent;

  return (
    <div>
      <FocusSafeNavigationItem
        role="treeitem"
        aria-expanded={entry.is_dir ? expanded : undefined}
        tabIndex={isActive ? 0 : -1}
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        title={entry.path}
        style={{
          paddingLeft,
          fontSize: `${style.fontSize}px`,
          fontFamily: style.fontFamily,
          lineHeight: style.lineHeight,
        }}
        className={`group relative flex min-h-7 w-full min-w-0 items-center gap-1.5 rounded py-1.5 pr-2 text-left cursor-pointer select-none transition-colors duration-[var(--motion-base)] ease-[var(--ease-in-out)] ${
          isActive
            ? 'bg-accent text-accent-foreground before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded before:bg-primary'
            : isHidden
              ? 'text-muted-foreground hover:bg-muted hover:text-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground'
        }`}
      >
        {/* 展开/折叠箭头（仅目录） */}
        <span className="shrink-0 w-4 h-4 flex items-center justify-center">
          {entry.is_dir ? (
            expanded ? (
              <ChevronDown className="w-3.5 h-3.5 transition-transform duration-[var(--motion-base)] ease-[var(--ease-out)]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 transition-transform duration-[var(--motion-base)] ease-[var(--ease-out)]" />
            )
          ) : null}
        </span>

        {/* 图标：界面保持灰阶；活动行由父级颜色把图标提到 readout */}
        <span className="shrink-0 flex items-center justify-center">
          {entry.is_dir ? (
            expanded ? (
              <FolderOpen className="w-4 h-4" />
            ) : (
              <Folder className="w-4 h-4" />
            )
          ) : (
            (() => {
              const { Icon } = getFileIcon(entry.name);
              return <Icon className="w-4 h-4" />;
            })()
          )}
        </span>

        {/* 名称 */}
        <span className={`truncate flex-1 ${isCompact ? 'font-medium' : ''}`}>
          {isCompact ? (
            <>
              {entry.compact_name!.split('.').map((part, i) => (
                <span key={i}>
                  {i > 0 && <span className="text-muted-foreground">/</span>}
                  {part}
                </span>
              ))}
            </>
          ) : (
            displayName
          )}
        </span>
        {loading && (
          <span
            role="status"
            aria-label="正在加载"
            className="inline-block h-3 w-3 shrink-0 animate-spin rounded-full border-[1.5px] border-muted-foreground/30 border-t-muted-foreground"
          />
        )}
      </FocusSafeNavigationItem>

      {/* 子项：条件渲染 */}
      {entry.is_dir && expanded && children && children.length > 0 && (
        <div>
          {children.map((child) => (
            <TreeNode
              key={child.path}
              entry={child}
              depth={depth + 1}
              style={style}
              showHidden={showHidden}
              refreshVersion={refreshVersion}
            />
          ))}
        </div>
      )}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={contextMenu.items}
          onClose={() => setContextMenu(null)}
        />
      )}
      {pendingDelete && (
        <DeletePathDialog
          name={pendingDelete.compact_name || pendingDelete.name}
          path={pendingDelete.path}
          isDirectory={pendingDelete.is_dir}
          hasUnsavedChanges={hasUnsavedChanges}
          deleting={deleting}
          error={deleteError}
          onConfirm={handleConfirmDelete}
          onCancel={() => {
            if (!deleting) {
              setPendingDelete(null);
              setDeleteError(null);
            }
          }}
        />
      )}
      {pendingRename && (
        <RenamePathDialog
          currentName={pendingRename.name}
          parentPath={pendingRename.path.replace(/[\\/][^\\/]+$/, '')}
          aiSource={pendingRename.is_dir ? undefined : {
            load: async () => {
              const openTab = useEditorStore.getState().tabs.find(
                (tab) => tab.path === pendingRename.path,
              );
              if (openTab) {
                return { content: openTab.content, language: openTab.language };
              }
              const content = await readFile(pendingRename.path);
              return {
                content,
                language: detectLanguage(pendingRename.path, content),
              };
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

interface FileTreeProps {
  width?: number;
  modeToggle?: ReactNode;
}

function FileTree({ width, modeToggle }: FileTreeProps) {
  const folderPath = useEditorStore((s) => s.folderPath);
  const folderTree = useEditorStore((s) => s.folderTree);
  const folderTreeVersion = useEditorStore((s) => s.folderTreeVersion);
  const closeFolder = useEditorStore((s) => s.closeFolder);
  const openFolder = useEditorStore((s) => s.openFolder);

  // 在顶层读取侧边栏设置，通过 props 传递给 TreeNode，避免每个节点都订阅 store。
  const sidebarFontSize = useSettingsStore((s) => s.settings.sidebarFontSize);
  const sidebarFontFamily = useSettingsStore((s) => s.settings.sidebarFontFamily);
  const sidebarLineHeight = useSettingsStore((s) => s.settings.sidebarLineHeight);
  const sidebarIndent = useSettingsStore((s) => s.settings.sidebarIndent);
  const showHidden = useSettingsStore((s) => s.settings.showHidden);
  const updateSetting = useSettingsStore((s) => s.updateSetting);

  const sidebarStyle: SidebarStyleProps = {
    fontSize: sidebarFontSize,
    fontFamily: sidebarFontFamily,
    lineHeight: sidebarLineHeight,
    indent: sidebarIndent,
  };

  const handleToggleHidden = async () => {
    if (!folderPath) return;
    const nextValue = !showHidden;
    updateSetting('showHidden', nextValue);
    try {
      const tree = await listDirectory(folderPath, nextValue);
      openFolder(folderPath, tree);
    } catch (err) {
      console.error('Failed to refresh folder tree:', err);
    }
  };

  const folderName = folderPath
    ? folderPath.split(/[\\/]/).filter(Boolean).pop() || folderPath
    : '文件树';

  return (
    <div
      style={{ width: width ?? 256 }}
      className="shrink-0 h-full flex flex-col overflow-hidden bg-card border-r border-border select-none"
    >
      {modeToggle}
      {/* 标题 = 文件夹名 */}
      <div className="flex items-center justify-between h-11 px-4 shrink-0">
        <span
          title={folderPath || '文件树'}
          className="truncate text-[13px] font-semibold tracking-[-0.1px] text-foreground"
        >
          {folderName}
        </span>
        <div className="flex items-center gap-1">
          {folderPath && (
            <>
              <Tooltip content={showHidden ? '隐藏隐藏文件夹' : '显示隐藏文件夹'}>
                <FocusSafeButton
                  aria-label="显示隐藏文件夹"
                  aria-pressed={showHidden}
                  onClick={handleToggleHidden}
                  variant="ghost"
                  size="icon"
                  className="size-6 aria-pressed:text-foreground"
                >
                  {showHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </FocusSafeButton>
              </Tooltip>
              <Tooltip content="关闭文件夹">
                <FocusSafeButton
                  aria-label="关闭文件夹"
                  onClick={closeFolder}
                  variant="ghost"
                  size="icon"
                  className="size-6"
                >
                  <X className="w-3.5 h-3.5" />
                </FocusSafeButton>
              </Tooltip>
            </>
          )}
        </div>
      </div>

      {/* 文件树（纵向滚动） */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin py-1 px-1.5">
        {!folderPath || !folderTree ? (
          <div className="flex h-full items-center justify-center px-4 text-center text-xs text-muted-foreground">
            未打开文件夹
          </div>
        ) : (
          folderTree.map((entry) => (
            <TreeNode
              key={entry.path}
              entry={entry}
              depth={0}
              style={sidebarStyle}
              showHidden={showHidden}
              refreshVersion={folderTreeVersion}
            />
          ))
        )}
      </div>
    </div>
  );
}

export default FileTree;
