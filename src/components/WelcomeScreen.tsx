import { Plus, SquareTerminal, FolderOpen, FilePlus, FileText, Save, SquareX, PanelsTopLeft } from 'lucide-react';
import { isMac } from '../utils/shortcuts';
import type { ThemeMode } from '../theme/tokens';
import FocusSafeButton from './ui/FocusSafeButton';

interface WelcomeScreenProps {
  onOpenFile: () => void;
  onOpenFolder: () => void;
  onNewTab: () => void;
  onNewTerminal: () => void;
  onNewFile: () => void;
  theme?: ThemeMode;
}

function ShortcutKeys({ keys }: { keys: readonly string[] }) {
  return (
    <span className="flex shrink-0 items-center gap-1" aria-label={keys.join(' + ')}>
      {keys.map((key, index) => (
        <kbd
          key={`${key}-${index}`}
          className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-[3px] border border-input bg-transparent px-1 font-mono text-[11px] leading-none text-muted-foreground"
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}

function WelcomeScreen({ onOpenFile, onOpenFolder, onNewTab, onNewTerminal, onNewFile, theme = 'dark' }: WelcomeScreenProps) {
  const modKey = isMac ? '⌘' : 'Ctrl';
  const shiftKey = isMac ? '⇧' : 'Shift';
  const ctrlKey = isMac ? '⌃' : 'Ctrl';
  const tabKey = isMac ? '⇥' : 'Tab';
  const actions = [
    { keys: [modKey, 'O'], label: '打开文件', icon: FileText, onClick: onOpenFile },
    { keys: [shiftKey, modKey, 'O'], label: '打开文件夹', icon: FolderOpen, onClick: onOpenFolder },
    { keys: [modKey, 'T'], label: '新建标签页', icon: Plus, onClick: onNewTab },
    { keys: [shiftKey, modKey, 'T'], label: '新建终端', icon: SquareTerminal, onClick: onNewTerminal },
    { keys: [modKey, 'N'], label: '新建文件', icon: FilePlus, onClick: onNewFile },
    { keys: [modKey, 'S'], label: '保存文件', icon: Save, onClick: undefined },
    { keys: [modKey, 'W'], label: '关闭标签', icon: SquareX, onClick: undefined },
    { keys: [ctrlKey, tabKey], label: '切换标签', icon: PanelsTopLeft, onClick: undefined },
  ] as const;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-auto bg-background text-foreground select-none animate-fade-in">
      <div className="flex shrink-0 flex-1 flex-col justify-center px-6 py-10 sm:px-12 lg:px-[150px]">
        <h1 className="text-[34px] lg:text-[44px] font-semibold tracking-[-1.1px] leading-[1.08]">
          BinBot Editor
        </h1>
        <p className="mt-2.5 text-sm text-muted-foreground">把文件拖到窗口即可打开</p>

        <div className="mt-8 lg:mt-11 w-full max-w-[340px] border-t border-border">
          {actions.map((action) => (
            <FocusSafeButton
              key={action.label}
              variant="plain"
              size="plain"
              onClick={action.onClick}
              disabled={!action.onClick}
              className="press-key flex h-[38px] lg:h-[42px] w-full items-center justify-between gap-3 border-b border-border text-left text-sm text-foreground hover:text-primary disabled:pointer-events-none disabled:text-dim"
            >
              <span className="flex items-center gap-2.5">
                <action.icon className="size-[15px]" />
                {action.label}
              </span>
              <ShortcutKeys keys={action.keys} />
            </FocusSafeButton>
          ))}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between px-6 pb-6 sm:px-12 lg:px-[150px] font-mono text-[10.5px] text-dim">
        <span>v0.19.1</span>
        <span>{theme === 'light' ? '浅色 · 日光' : '深色 · OLED'}</span>
      </div>
    </div>
  );
}

export default WelcomeScreen;
