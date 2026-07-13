import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import { FilePenLine } from 'lucide-react';
import { validatePathName } from '../utils/pathRename';
import FocusSafeBackdrop from './ui/FocusSafeBackdrop';
import FocusSafeButton from './ui/FocusSafeButton';
import { useTemporaryFocus } from '../hooks/useTemporaryFocus';

interface RenamePathDialogProps {
  currentName: string;
  suggestion?: string;
  parentPath: string;
  renaming: boolean;
  error: string | null;
  onConfirm: (newName: string) => void;
  onCancel: () => void;
}

function RenamePathDialog({
  currentName,
  suggestion,
  parentPath,
  renaming,
  error,
  onConfirm,
  onCancel,
}: RenamePathDialogProps) {
  const [name, setName] = useState(suggestion ?? currentName);
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLFormElement>(null);
  useTemporaryFocus({ active: true, containerRef: dialogRef, initialFocusRef: inputRef, onEscape: () => { if (!renaming) onCancel(); } });

  useEffect(() => {
    inputRef.current?.select();
  }, []);

  const submit = () => {
    if (renaming) return;
    const problem = validatePathName(name);
    setValidationError(problem);
    if (!problem) onConfirm(name);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
    } else if (event.key === 'Escape' && !renaming) {
      event.preventDefault();
      onCancel();
    }
  };

  const visibleError = validationError || error;

  return (
    <FocusSafeBackdrop
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/45 p-6"
      onDismiss={() => { if (!renaming) onCancel(); }}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-path-title"
        onSubmit={handleSubmit}
        className="w-[460px] max-w-full overflow-hidden rounded-lg border border-gray-200 bg-white shadow-2xl dark:border-[#3c3c3c] dark:bg-[#252526]"
      >
        <div className="flex items-center gap-3 px-5 pt-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-500/15">
            <FilePenLine className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <h2 id="rename-path-title" className="text-base font-semibold text-gray-900 dark:text-gray-100">重命名</h2>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{parentPath}</p>
          </div>
        </div>

        <div className="px-5 pt-4">
          <label htmlFor="rename-path-input" className="mb-1.5 block text-xs font-medium text-gray-600 dark:text-gray-300">
            新名称
          </label>
          <input
            ref={inputRef}
            id="rename-path-input"
            autoFocus
            value={name}
            disabled={renaming}
            onChange={(event) => {
              setName(event.target.value);
              setValidationError(null);
            }}
            onKeyDown={handleKeyDown}
            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition-colors focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60 dark:border-[#4b4b4b] dark:bg-[#1e1e1e] dark:text-gray-100"
          />
          {visibleError && <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">{visibleError}</p>}
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-gray-200 px-5 py-4 dark:border-[#3c3c3c]">
          <FocusSafeButton
            disabled={renaming}
            onClick={onCancel}
            className="rounded-md px-4 py-1.5 text-sm text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-[#333]"
          >
            取消
          </FocusSafeButton>
          <FocusSafeButton
            disabled={renaming}
            onClick={submit}
            className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
          >
            {renaming ? '正在重命名…' : '重命名'}
          </FocusSafeButton>
        </div>
      </form>
    </FocusSafeBackdrop>
  );
}

export default RenamePathDialog;
