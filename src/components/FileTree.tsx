import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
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
import { isFileTab } from '../types';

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

  const activeTab = tabs.filter(isFileTab).find((tab) => tab.id === activeTabId);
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
      isFileTab(tab)
      && tab.path !== null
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
    isFileTab(tab)
    && tab.isDirty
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
        className={`group flex min-h-7 w-full min-w-0 items-center gap-1.5 py-1.5 pr-2 text-left cursor-pointer select-none transition-colors duration-150 ${
          isActive
            ? 'bg-brand/10 dark:bg-brand/20 text-gray-900 dark:text-gray-100'
            : isHidden
              ? 'text-gray-400 dark:text-gray-500 hover:bg-gray-200/50 dark:hover:bg-[#2a2a2b]/70'
              : 'text-gray-600 dark:text-gray-400 hover:bg-gray-200/70 dark:hover:bg-[#2a2a2b]'
        }`}
      >
        {/* 展开/折叠箭头（仅目录） */}
        <span className="shrink-0 w-4 h-4 flex items-center justify-center">
          {entry.is_dir ? (
            expanded ? (
              <ChevronDown className="w-3.5 h-3.5 transition-transform duration-150" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 transition-transform duration-150" />
            )
          ) : null}
        </span>

        {/* 图标：目录用文件夹图标，文件按类型显示彩色图标 */}
        <span className="shrink-0 flex items-center justify-center">
          {entry.is_dir ? (
            expanded ? (
              <FolderOpen className={`w-4 h-4 ${isHidden ? 'text-gray-400 dark:text-gray-500' : 'text-blue-500 dark:text-blue-400'}`} />
            ) : (
              <Folder className={`w-4 h-4 ${isHidden ? 'text-gray-400 dark:text-gray-500' : 'text-blue-500 dark:text-blue-400'}`} />
            )
          ) : (
            (() => {
              const { Icon, color } = getFileIcon(entry.name);
              return <Icon className={`w-4 h-4 ${color}`} />;
            })()
          )}
        </span>

        {/* 名称 */}
        <span className={`truncate flex-1 ${isCompact ? 'font-medium' : ''}`}>
          {isCompact ? (
            <>
              {entry.compact_name!.split('.').map((part, i) => (
                <span key={i}>
                  {i > 0 && <span className="text-gray-400 dark:text-gray-500">/</span>}
                  {part}
                </span>
              ))}
            </>
          ) : (
            displayName
          )}
        </span>
        {loading && <span className="text-xs text-gray-400 animate-pulse">…</span>}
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
              const openTab = useEditorStore.getState().tabs.filter(isFileTab).find(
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
}

function FileTree({ width }: FileTreeProps) {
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
    ? folderPath.split('/').filter(Boolean).pop() || folderPath
    : '文件树';

  return (
    <div
      style={{ width: width ?? 240 }}
      className="shrink-0 h-full flex flex-col bg-gray-100 dark:bg-[#252526] select-none transition-colors duration-200"
    >
      {/* 标题栏 */}
      <div
        className="flex items-center justify-between h-9 px-3 shrink-0 border-b border-gray-200 dark:border-[#2d2d2d]"
      >
        <span
          title={folderPath || '文件树'}
          className="truncate text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400"
        >
          {folderName}
        </span>
        <div className="flex items-center gap-1">
          {folderPath && (
            <>
              <Tooltip content={showHidden ? '隐藏隐藏文件夹' : '显示隐藏文件夹'}>
                <FocusSafeButton
                  onClick={handleToggleHidden}
                  className={`shrink-0 flex items-center justify-center w-5 h-5 rounded transition-colors duration-100 hover:bg-gray-300 dark:hover:bg-[#3a3a3a] ${
                    showHidden
                      ? 'text-brand dark:text-violet-300'
                      : 'text-gray-400 dark:text-gray-500'
                  }`}
                >
                  {showHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                </FocusSafeButton>
              </Tooltip>
              <Tooltip content="关闭文件夹">
                <FocusSafeButton
                  onClick={closeFolder}
                  className="shrink-0 flex items-center justify-center w-5 h-5 rounded transition-transform duration-100 hover:scale-110 hover:bg-gray-300 dark:hover:bg-[#3a3a3a] text-gray-500 dark:text-gray-400"
                >
                  <X className="w-3.5 h-3.5" />
                </FocusSafeButton>
              </Tooltip>
            </>
          )}
        </div>
      </div>

      {/* 文件树（纵向滚动） */}
      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin py-1">
        {!folderPath || !folderTree ? (
          <div className="flex h-full items-center justify-center px-4 text-center text-xs text-gray-400 dark:text-gray-500">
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
