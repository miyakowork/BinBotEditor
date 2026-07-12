import { FileText, FolderOpen, FilePlus } from 'lucide-react';
import FocusSafeButton from './ui/FocusSafeButton';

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
          className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-gray-200/90 bg-gradient-to-b from-white to-gray-100 font-mono text-[11px] font-semibold leading-none text-gray-600 shadow-[0_1px_0_rgba(15,23,42,0.18),0_2px_5px_rgba(15,23,42,0.08)] dark:border-white/10 dark:from-[#343434] dark:to-[#292929] dark:text-gray-300 dark:shadow-[0_1px_0_rgba(0,0,0,0.7),0_2px_5px_rgba(0,0,0,0.28)]"
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}

function WelcomeScreen({ onOpenFile, onOpenFolder, onNewFile }: WelcomeScreenProps) {
  const shortcuts = [
    { keys: ['⌘', 'O'], label: '打开文件', onClick: onOpenFile },
    { keys: ['⇧', '⌘', 'O'], label: '打开文件夹', onClick: onOpenFolder },
    { keys: ['⌘', 'N'], label: '新建文件', onClick: onNewFile },
    { keys: ['⌘', 'S'], label: '保存文件', onClick: undefined },
    { keys: ['⌘', 'W'], label: '关闭标签', onClick: undefined },
    { keys: ['⌃', '⇥'], label: '切换标签', onClick: undefined },
  ] as const;

  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-center bg-white dark:bg-[#1e1e1e] text-gray-700 dark:text-gray-300 select-none animate-fade-in">
      <FileText className="w-16 h-16 mb-4 text-gray-300 dark:text-gray-600 animate-float" />

      <h1 className="text-3xl font-semibold tracking-tight text-gray-800 dark:bg-gradient-to-r dark:from-blue-400 dark:to-purple-500 dark:bg-clip-text dark:text-transparent">
        BinBot Editor
      </h1>

      <p className="mt-3 text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2 transition-colors duration-200">
        <FolderOpen className="w-4 h-4" />
        <span className="inline-flex items-center gap-1.5">
          按 <ShortcutKeys keys={['⌘', 'O']} /> 打开文件，或拖拽文件到窗口
        </span>
      </p>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2 transition-colors duration-200">
        <FilePlus className="w-4 h-4" />
        <span className="inline-flex items-center gap-1.5">
          按 <ShortcutKeys keys={['⌘', 'N']} /> 新建空白文件
        </span>
      </p>

      <div className="mt-8 w-80 space-y-1">
        {shortcuts.map((shortcut, index) => (
          <FocusSafeButton
            key={shortcut.label}
            type="button"
            onClick={shortcut.onClick}
            disabled={!shortcut.onClick}
            className="group flex min-h-9 w-full cursor-pointer items-center justify-between rounded-lg px-3 text-sm text-gray-500 transition-colors duration-150 hover:bg-gray-50 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 dark:text-gray-400 dark:hover:bg-white/[0.035] dark:hover:text-gray-200 disabled:pointer-events-none disabled:text-gray-400/65 dark:disabled:text-gray-500/70 animate-slide-in"
            style={{ animationDelay: `${150 + index * 60}ms` }}
          >
            <span>{shortcut.label}</span>
            <ShortcutKeys keys={shortcut.keys} slots={3} />
          </FocusSafeButton>
        ))}
      </div>
    </div>
  );
}

export default WelcomeScreen;
