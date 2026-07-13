import { useRef } from 'react';
import { AlertTriangle, File, Folder } from 'lucide-react';
import FocusSafeBackdrop from './ui/FocusSafeBackdrop';
import FocusSafeButton from './ui/FocusSafeButton';
import { useTemporaryFocus } from '../hooks/useTemporaryFocus';

interface DeletePathDialogProps {
  name: string;
  path: string;
  isDirectory: boolean;
  hasUnsavedChanges: boolean;
  deleting: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

function DeletePathDialog({
  name,
  path,
  isDirectory,
  hasUnsavedChanges,
  deleting,
  error,
  onConfirm,
  onCancel,
}: DeletePathDialogProps) {
  const dialogRef = useRef<HTMLFormElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useTemporaryFocus({ active: true, containerRef: dialogRef, initialFocusRef: cancelRef, onEscape: () => { if (!deleting) onCancel(); } });

  const TargetIcon = isDirectory ? Folder : File;
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (deleting) return;
    onConfirm();
  };

  return (
    <FocusSafeBackdrop
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-6"
      onDismiss={() => { if (!deleting) onCancel(); }}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-path-title"
        onSubmit={handleSubmit}
        className="w-[460px] max-w-full overflow-hidden rounded-lg border border-gray-200 bg-white shadow-2xl dark:border-[#3c3c3c] dark:bg-[#252526]"
      >
        <div className="flex gap-3 px-5 pt-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 dark:bg-red-500/15">
            <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="delete-path-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">
              {isDirectory ? '删除文件夹' : '删除文件'}
            </h2>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
              确定要永久删除“{name}”吗？此操作无法撤销。
            </p>
          </div>
        </div>

        <div className="mx-5 mt-4 flex items-center gap-2 rounded-md bg-gray-100 px-3 py-2 dark:bg-[#2d2d2d]">
          <TargetIcon className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" />
          <span title={path} className="truncate text-xs text-gray-600 dark:text-gray-300">{path}</span>
        </div>

        {isDirectory && (
          <p className="mx-5 mt-3 text-xs leading-relaxed text-red-600 dark:text-red-400">
            此操作将递归删除其中的所有文件和子文件夹。
          </p>
        )}
        {hasUnsavedChanges && (
          <p className="mx-5 mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            存在未保存的修改，继续删除将永久丢失这些修改。
          </p>
        )}
        {error && (
          <p role="alert" className="mx-5 mt-2 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-500/10 dark:text-red-300">
            {error}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2 border-t border-gray-200 px-5 py-4 dark:border-[#3c3c3c]">
          <FocusSafeButton
            ref={cancelRef}
            type="button"
            disabled={deleting}
            onClick={onCancel}
            className="rounded-md px-4 py-1.5 text-sm text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-[#333]"
          >
            取消
          </FocusSafeButton>
          <FocusSafeButton
            type="submit"
            disabled={deleting}
            onPointerDown={(event) => {
              if (event.button === 0 && !deleting) onConfirm();
            }}
            className="rounded-md bg-red-600 px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-wait disabled:opacity-60"
          >
            {deleting ? '正在删除…' : '永久删除'}
          </FocusSafeButton>
        </div>
      </form>
    </FocusSafeBackdrop>
  );
}

export default DeletePathDialog;
