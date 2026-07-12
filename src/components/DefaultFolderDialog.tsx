import { useEffect } from 'react';
import { FolderOpen } from 'lucide-react';
import FocusSafeBackdrop from './ui/FocusSafeBackdrop';
import FocusSafeButton from './ui/FocusSafeButton';

interface DefaultFolderDialogProps {
  /** 用户点击“选择文件夹”时触发（在父组件里弹出系统选择器并保存/打开）。 */
  onSelectFolder: () => void;
  /** 用户点击“暂不设置”、按 Escape 或点击遮罩时触发。 */
  onSkip: () => void;
}

/**
 * 首次启动且未配置默认工作目录时的居中引导弹窗。
 * 视觉风格与 NewFileDialog 保持一致（同样的圆角、边框、遮罩与按钮）。
 */
function DefaultFolderDialog({ onSelectFolder, onSkip }: DefaultFolderDialogProps) {
  // 支持 Escape 关闭（等同“暂不设置”）
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onSkip();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onSelectFolder();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onSkip, onSelectFolder]);

  return (
    <FocusSafeBackdrop
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/50 animate-fade-in"
      onDismiss={onSkip}
    >
      <div className="w-[420px] bg-white dark:bg-[#252526] rounded-lg shadow-2xl border border-gray-200 dark:border-[#3c3c3c] overflow-hidden">
        {/* 图标 + 标题 */}
        <div className="flex flex-col items-center px-6 pt-7 pb-2 text-center">
          <div className="flex items-center justify-center w-12 h-12 rounded-full bg-blue-50 dark:bg-blue-500/15 mb-3">
            <FolderOpen className="w-6 h-6 text-blue-500 dark:text-blue-400" />
          </div>
          <h2 className="text-base font-semibold text-gray-800 dark:text-gray-200">
            设置默认工作目录
          </h2>
          <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
            你还没有设置默认工作目录。设置后，每次启动 BinBot Editor
            会自动为你打开这个文件夹，省去反复手动打开的步骤。
          </p>
        </div>

        {/* 操作按钮 */}
        <div className="flex items-center justify-center gap-2 px-6 py-4 mt-2">
          <FocusSafeButton
            onClick={onSkip}
            className="px-4 py-1.5 text-sm rounded-md text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-[#2d2d2d] transition-colors"
          >
            暂不设置
          </FocusSafeButton>
          <FocusSafeButton
            onClick={onSelectFolder}
            className="flex items-center gap-1.5 px-4 py-1.5 text-sm rounded-md bg-blue-500 hover:bg-blue-600 text-white font-medium transition-colors"
          >
            <FolderOpen className="w-4 h-4" />
            选择文件夹
          </FocusSafeButton>
        </div>

        {/* 提示：稍后可在设置中修改 */}
        <div className="px-6 pb-4 -mt-1 text-center text-xs text-gray-400 dark:text-gray-500">
          稍后也可在「设置 · 文件」中随时修改
        </div>
      </div>
    </FocusSafeBackdrop>
  );
}

export default DefaultFolderDialog;
