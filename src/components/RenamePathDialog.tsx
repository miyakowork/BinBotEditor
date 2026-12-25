import { FormEvent, useRef, useState } from 'react';
import { validatePathName } from '../utils/pathRename';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';
import FocusSafeButton from './ui/FocusSafeButton';

interface RenamePathDialogProps {
  currentName: string;
  parentPath: string;
  renaming: boolean;
  error: string | null;
  onConfirm: (newName: string) => void;
  onCancel: () => void;
}

function RenamePathDialog({
  currentName,
  parentPath,
  renaming,
  error,
  onConfirm,
  onCancel,
}: RenamePathDialogProps) {
  const [name, setName] = useState(currentName);
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectOnFirstFocus = useRef(true);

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

  const visibleError = validationError || error;

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !renaming) onCancel(); }}>
      <DialogContent initialFocus={inputRef} className="w-[460px]">
        <form onSubmit={handleSubmit}>
          <div className="px-5 pt-5">
            <DialogTitle className="text-[15px] font-semibold">重命名</DialogTitle>
            <DialogDescription className="mt-1 truncate font-mono text-[11.5px] text-muted-foreground" title={parentPath}>{parentPath}</DialogDescription>
          </div>

          <div className="px-5 pt-4">
            <label htmlFor="rename-path-input" className="mb-1.5 block text-xs text-muted-foreground">
              新名称
            </label>
            <Input
              className="w-full"
              ref={inputRef}
              id="rename-path-input"
              onFocus={(event) => {
                if (!selectOnFirstFocus.current) return;
                selectOnFirstFocus.current = false;
                event.currentTarget.select();
              }}
              value={name}
              disabled={renaming}
              onChange={(event) => {
                setName(event.target.value);
                setValidationError(null);
              }}
            />
            {visibleError && <p role="alert" className="mt-2 text-xs text-destructive">{visibleError}</p>}
          </div>

          <div className="mt-5 flex items-center justify-end gap-2 border-t border-border px-5 py-3.5">
            <FocusSafeButton
              disabled={renaming}
              onClick={onCancel}
              variant="ghost"
              size="default"
            >
              取消
            </FocusSafeButton>
            <FocusSafeButton
              disabled={renaming}
              type="submit"
              variant="default"
              size="default"
            >
              {renaming ? '正在重命名…' : '重命名'}
            </FocusSafeButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default RenamePathDialog;
