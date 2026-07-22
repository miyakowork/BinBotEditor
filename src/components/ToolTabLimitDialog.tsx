import { AlertTriangle } from 'lucide-react';
import { useRef } from 'react';
import { useTemporaryFocus } from '../hooks/useTemporaryFocus';
import FocusSafeBackdrop from './ui/FocusSafeBackdrop';
import FocusSafeButton from './ui/FocusSafeButton';

interface ToolTabLimitDialogProps {
  count: number;
  limit: number;
  onCancel: () => void;
  onForceCreate: () => void;
  onOpenSettings: () => void;
}

export default function ToolTabLimitDialog({
  count,
  limit,
  onCancel,
  onForceCreate,
  onOpenSettings,
}: ToolTabLimitDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useTemporaryFocus({
    active: true,
    containerRef: dialogRef,
    initialFocusRef: dialogRef,
    onEscape: onCancel,
  });

  return (
    <FocusSafeBackdrop
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-4 backdrop-blur-sm dark:bg-black/50"
      onDismiss={onCancel}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tool-tab-limit-title"
        tabIndex={-1}
        className="w-full max-w-[430px] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xl outline-none dark:border-[#3c3c3c] dark:bg-[#252526]"
      >
        <div className="flex items-start gap-3 border-b border-gray-100 px-5 py-4 dark:border-[#343434]">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 id="tool-tab-limit-title" className="text-sm font-semibold text-gray-900 dark:text-gray-100">工具 Tab 已达到上限</h2>
            <p className="mt-1 text-xs leading-5 text-gray-500 dark:text-gray-400">
              当前已有 {count} 个工具 Tab，设置上限为 {limit} 个。
            </p>
          </div>
        </div>

        <div className="px-5 py-4 text-xs leading-5 text-gray-600 dark:text-gray-300">
          你可以本次强制新增，或前往设置调整最大数量。已有工具 Tab 不会被自动关闭。
        </div>

        <div className="flex items-center justify-end gap-2 bg-gray-50 px-5 py-3 dark:bg-[#202020]">
          <FocusSafeButton
            onClick={onCancel}
            className="rounded-md px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-200 dark:text-gray-300 dark:hover:bg-[#333]"
          >取消</FocusSafeButton>
          <FocusSafeButton
            onClick={onOpenSettings}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:border-brand hover:text-brand dark:border-[#4a4a4a] dark:text-gray-200 dark:hover:border-violet-400 dark:hover:text-violet-300"
          >前往设置</FocusSafeButton>
          <FocusSafeButton
            onClick={onForceCreate}
            className="rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-brand-hover"
          >强制新增</FocusSafeButton>
        </div>
      </div>
    </FocusSafeBackdrop>
  );
}
