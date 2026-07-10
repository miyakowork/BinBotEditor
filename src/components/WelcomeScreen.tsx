import { FileText, FolderOpen, FilePlus } from 'lucide-react';

const shortcuts = [
  { keys: '⌘ O', label: '打开文件' },
  { keys: '⇧⌘ O', label: '打开文件夹' },
  { keys: '⌘ N', label: '新建文件' },
  { keys: '⌘ S', label: '保存文件' },
  { keys: '⌘ W', label: '关闭标签' },
  { keys: '⌃ ⇥', label: '切换标签' },
];

function WelcomeScreen() {
  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-center bg-white dark:bg-[#1e1e1e] text-gray-700 dark:text-gray-300 select-none animate-fade-in">
      <FileText className="w-16 h-16 mb-4 text-gray-300 dark:text-gray-600 animate-float" />

      <h1 className="text-3xl font-semibold tracking-tight text-gray-800 dark:bg-gradient-to-r dark:from-blue-400 dark:to-purple-500 dark:bg-clip-text dark:text-transparent">
        BinBot Editor
      </h1>

      <p className="mt-3 text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2 transition-colors duration-200">
        <FolderOpen className="w-4 h-4" />
        按 <kbd className="px-1.5 py-0.5 mx-0.5 rounded bg-gray-100 dark:bg-[#2d2d2d] border border-gray-200 dark:border-[#3a3a3a] text-xs font-mono transition-transform duration-100 hover:scale-105">⌘ O</kbd> 打开文件，或拖拽文件到窗口
      </p>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400 flex items-center gap-2 transition-colors duration-200">
        <FilePlus className="w-4 h-4" />
        按 <kbd className="px-1.5 py-0.5 mx-0.5 rounded bg-gray-100 dark:bg-[#2d2d2d] border border-gray-200 dark:border-[#3a3a3a] text-xs font-mono transition-transform duration-100 hover:scale-105">⌘ N</kbd> 新建空白文件
      </p>

      <div className="mt-8 w-72 space-y-1.5">
        {shortcuts.map((s, i) => (
          <div
            key={s.label}
            className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 animate-slide-in"
            style={{ animationDelay: `${150 + i * 60}ms` }}
          >
            <span>{s.label}</span>
            <kbd className="px-2 py-0.5 rounded bg-gray-100 dark:bg-[#2d2d2d] border border-gray-200 dark:border-[#3a3a3a] font-mono transition-transform duration-100 hover:scale-105">
              {s.keys}
            </kbd>
          </div>
        ))}
      </div>
    </div>
  );
}

export default WelcomeScreen;
