import { FolderOpen, FilePlus, FileText, Save, SquareX, PanelsTopLeft } from 'lucide-react';
import FocusSafeButton from './ui/FocusSafeButton';

const appIcon = new URL('../../icon-source.svg', import.meta.url).href;

interface WelcomeScreenProps {
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onNewFile: () => void;
}

interface ShortcutKeysProps {
  keys: readonly string[];
  slots?: number;
}

function ShortcutKeys({ keys, slots = keys.length }: ShortcutKeysProps) {
  const emptySlots = Array.from({ length: slots - keys.length });

  return (
    <span
      className="inline-grid shrink-0 grid-flow-col gap-1"
      style={{ gridTemplateColumns: `repeat(${slots}, 1.5rem)` }}
      aria-label={keys.join(' + ')}
    >
      {emptySlots.map((_, index) => (
        <span key={`empty-${index}`} className="h-6 w-6" aria-hidden="true" />
      ))}
      {keys.map((key, index) => (
        <kbd
          key={`${key}-${index}`}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-border bg-background font-mono text-[11px] font-medium leading-none text-muted-foreground shadow-sm"
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}

function WelcomeScreen({ onOpenFile, onOpenFolder, onNewFile }: WelcomeScreenProps) {
  const shortcuts = [
    { keys: ['⌘', 'O'], label: '打开文件', icon: FileText, onClick: onOpenFile },
    { keys: ['⇧', '⌘', 'O'], label: '打开文件夹', icon: FolderOpen, onClick: onOpenFolder },
    { keys: ['⌘', 'N'], label: '新建文件', icon: FilePlus, onClick: onNewFile },
    { keys: ['⌘', 'S'], label: '保存文件', icon: Save, onClick: undefined },
    { keys: ['⌘', 'W'], label: '关闭标签', icon: SquareX, onClick: undefined },
    { keys: ['⌃', '⇥'], label: '切换标签', icon: PanelsTopLeft, onClick: undefined },
  ] as const;

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center overflow-auto bg-background py-6 text-foreground select-none animate-fade-in">
      <div className="my-auto flex w-80 max-w-full flex-col items-center px-3">
        <img src={appIcon} alt="" draggable={false} className="mb-2 size-20" />
        <h1 className="text-2xl font-semibold tracking-tight">BinBot Editor</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">将文件拖到窗口即可打开</p>

        <div className="mt-6 w-full space-y-1">
          {shortcuts.map((shortcut) => (
            <FocusSafeButton
              key={shortcut.label}
              variant="ghost"
              size="default"
              onClick={shortcut.onClick}
              disabled={!shortcut.onClick}
              className="flex h-10 w-full justify-start gap-2.5 text-foreground hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:text-muted-foreground disabled:opacity-70"
            >
              <shortcut.icon className={shortcut.onClick ? 'size-4 text-primary' : 'size-4'} />
              <span className="flex-1 text-left">{shortcut.label}</span>
              <ShortcutKeys keys={shortcut.keys} slots={3} />
            </FocusSafeButton>
          ))}
        </div>
      </div>
    </div>
  );
}

export default WelcomeScreen;
