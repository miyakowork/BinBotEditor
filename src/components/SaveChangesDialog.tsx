import { useRef } from 'react';
import { FileWarning } from 'lucide-react';
import { useTemporaryFocus } from '../hooks/useTemporaryFocus';
import FocusSafeBackdrop from './ui/FocusSafeBackdrop';
import FocusSafeButton from './ui/FocusSafeButton';

interface SaveChangesDialogProps {
  name: string;
  saving: boolean;
  error: string | null;
  onSave: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}

function SaveChangesDialog({
  name,
  saving,
  error,
  onSave,
  onDiscard,
  onCancel,
}: SaveChangesDialogProps) {
  const dialogRef = useRef<HTMLFormElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useTemporaryFocus({
    active: true,
    containerRef: dialogRef,
    initialFocusRef: cancelRef,
    onEscape: () => { if (!saving) onCancel(); },
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!saving) onSave();
  };

  return (
    <FocusSafeBackdrop
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-6 backdrop-blur-sm"
      onDismiss={() => { if (!saving) onCancel(); }}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-changes-title"
        onSubmit={handleSubmit}
        className="w-[460px] max-w-full overflow-hidden rounded-lg border border-gray-200 bg-white shadow-2xl dark:border-[#3c3c3c] dark:bg-[#252526]"
      >
        <div className="flex gap-3 px-5 pt-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-500/15">
            <FileWarning className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="save-changes-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
              是否保存更改？
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
              是否保存“{name}”？关闭后，未保存的内容将丢失。
            </p>
          </div>
        </div>

        {error && (
          <p role="alert" className="mx-5 mt-4 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-gray-200 px-5 py-4 dark:border-[#3c3c3c]">
          <FocusSafeButton
            type="button"
            disabled={saving}
            onClick={onDiscard}
            className="mr-auto rounded-md px-3 py-1.5 text-sm text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-500/10"
          >
            不保存
          </FocusSafeButton>
          <FocusSafeButton
            ref={cancelRef}
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="rounded-md px-4 py-1.5 text-sm text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-[#333]"
          >
            取消
          </FocusSafeButton>
          <FocusSafeButton
            type="submit"
            disabled={saving}
            className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
          >
            {saving ? '正在保存…' : '保存'}
          </FocusSafeButton>
        </div>
      </form>
    </FocusSafeBackdrop>
  );
}

export default SaveChangesDialog;
