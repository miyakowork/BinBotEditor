import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FilePlus, FileText, FolderOpen, PanelLeft, Save, Search, Settings, type LucideIcon,
} from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { openFile, searchFiles } from '../utils/fileOps';
import { formatAccel } from '../utils/shortcuts';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import FocusSafeButton from './ui/FocusSafeButton';

interface CommandPaletteProps {
  onClose: () => void;
  onNewFile: () => void;
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onSave: () => void;
}

interface FileHit {
  path: string;
  name: string;
}

interface PaletteRow {
  id: string;
  label: string;
  detail?: string;
  meta?: string;
  icon: LucideIcon;
  run: () => void | Promise<void>;
}

const KBD = 'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[3px] border border-input px-1 font-mono text-[10px] text-muted-foreground';

function CommandPalette({ onClose, onNewFile, onOpenFile, onOpenFolder, onSave }: CommandPaletteProps) {
  const folderPath = useEditorStore((s) => s.folderPath);
  const addTab = useEditorStore((s) => s.addTab);
  const openGlobalSearch = useEditorStore((s) => s.openGlobalSearch);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);
  const openSettings = useSettingsStore((s) => s.openSettings);

  const [query, setQuery] = useState('');
  const [fileHits, setFileHits] = useState<FileHit[]>([]);
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 文件：输入防抖 150ms 后按文件名搜索当前文件夹（每个文件取一条）。
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const q = query.trim();
    if (!q || !folderPath) {
      setFileHits([]);
      return;
    }
    debounceRef.current = setTimeout(async () => {
      try {
        const results = await searchFiles(folderPath, q, false);
        const seen = new Set<string>();
        const files: FileHit[] = [];
        for (const result of results) {
          if (seen.has(result.file_path)) continue;
          seen.add(result.file_path);
          files.push({ path: result.file_path, name: result.file_name });
          if (files.length >= 6) break;
        }
        setFileHits(files);
      } catch {
        setFileHits([]);
      }
    }, 150);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, folderPath]);

  const commands = useMemo<PaletteRow[]>(() => [
    { id: 'cmd-new', label: '新建文件', meta: formatAccel('CmdOrCtrl+N'), icon: FilePlus, run: () => onNewFile() },
    { id: 'cmd-open', label: '打开文件', meta: formatAccel('CmdOrCtrl+O'), icon: FileText, run: () => onOpenFile() },
    { id: 'cmd-folder', label: '打开文件夹', meta: formatAccel('CmdOrCtrl+Shift+O'), icon: FolderOpen, run: () => onOpenFolder() },
    { id: 'cmd-save', label: '保存文件', meta: formatAccel('CmdOrCtrl+S'), icon: Save, run: () => onSave() },
    {
      id: 'cmd-find', label: '在文件中查找', meta: formatAccel('CmdOrCtrl+Shift+F'), icon: Search,
      run: () => { onClose(); openGlobalSearch(); },
    },
    {
      id: 'cmd-sidebar', label: '切换侧边栏', icon: PanelLeft,
      run: () => { onClose(); toggleSidebar(); },
    },
    {
      id: 'cmd-settings', label: '打开设置', meta: formatAccel('CmdOrCtrl+,'), icon: Settings,
      run: () => { onClose(); openSettings(); },
    },
  ], [onClose, onNewFile, onOpenFile, onOpenFolder, onSave, openGlobalSearch, toggleSidebar, openSettings]);

  const trimmed = query.trim().toLowerCase();
  const filteredCommands = trimmed
    ? commands.filter((c) => c.label.toLowerCase().includes(trimmed))
    : commands;

  const fileRows = useMemo<PaletteRow[]>(() => fileHits.map((hit) => ({
    id: `file:${hit.path}`,
    label: hit.name,
    detail: folderPath && hit.path.startsWith(folderPath)
      ? hit.path.slice(folderPath.length).replace(/^[\\/]/, '')
      : hit.path,
    icon: FileText,
    run: async () => {
      try {
        const fileData = await openFile(hit.path);
        addTab(fileData);
        onClose();
      } catch (error) {
        console.error('Failed to open file from command palette:', error);
      }
    },
  })), [fileHits, folderPath, addTab, onClose]);

  const rows = [...fileRows, ...filteredCommands];

  useEffect(() => {
    setIndex(0);
  }, [query]);

  const runRow = (row: PaletteRow | undefined) => {
    if (!row) return;
    void row.run();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIndex((i) => (rows.length === 0 ? 0 : (i + 1) % rows.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIndex((i) => (rows.length === 0 ? 0 : (i - 1 + rows.length) % rows.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      runRow(rows[Math.min(index, rows.length - 1)]);
    }
  };

  const renderRow = (row: PaletteRow, rowIndex: number) => {
    const Icon = row.icon;
    const selected = rowIndex === index;
    return (
      <FocusSafeButton
        key={row.id}
        type="button"
        variant="plain"
        size="plain"
        restoreFocus="none"
        onClick={() => runRow(row)}
        onMouseEnter={() => setIndex(rowIndex)}
        className={`relative mx-1.5 flex h-9 w-[calc(100%-12px)] items-center gap-2.5 rounded px-2 text-left text-[13px] outline-none transition-colors duration-[var(--motion-fast)] ease-[var(--ease-out)] ${
          selected
            ? 'bg-secondary text-foreground before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded before:bg-primary'
            : 'text-foreground hover:bg-muted'
        }`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="shrink-0">{row.label}</span>
        {row.detail && <span className="min-w-0 truncate text-xs text-muted-foreground">{row.detail}</span>}
        {row.meta && <span className="ml-auto shrink-0 font-mono text-[11px] text-dim">{row.meta}</span>}
      </FocusSafeButton>
    );
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        initialFocus={inputRef}
        className="top-[72px] flex w-[560px] max-w-[calc(100vw-2rem)] translate-y-0 flex-col overflow-hidden p-0"
      >
        <DialogTitle className="sr-only">命令面板</DialogTitle>
        <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-border px-4">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            aria-label="搜索文件或命令"
            placeholder="搜索文件或命令"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-dim"
            spellCheck={false}
          />
          {query.trim() && (
            <span className="shrink-0 font-mono text-[11px] text-dim">{rows.length} 个结果</span>
          )}
        </div>

        <div className="max-h-[340px] overflow-y-auto py-1.5">
          {fileRows.length > 0 && (
            <>
              <div className="px-4 pb-1 pt-1.5 text-[11.5px] text-dim">文件</div>
              {fileRows.map((row, i) => renderRow(row, i))}
            </>
          )}
          {filteredCommands.length > 0 && (
            <>
              <div className="px-4 pb-1 pt-1.5 text-[11.5px] text-dim">命令</div>
              {filteredCommands.map((row, i) => renderRow(row, fileRows.length + i))}
            </>
          )}
          {rows.length === 0 && (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              没有匹配的命令，试试「在文件中查找」
            </div>
          )}
        </div>

        <div className="flex h-9 shrink-0 items-center gap-1.5 border-t border-border px-4 text-[11.5px] text-muted-foreground">
          <kbd className={KBD}>↑</kbd>
          <kbd className={KBD}>↓</kbd>
          <span>选择</span>
          <kbd className={KBD}>↵</kbd>
          <span>打开</span>
          <span className="flex-1" />
          <kbd className={KBD}>esc</kbd>
          <span>关闭</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default CommandPalette;
