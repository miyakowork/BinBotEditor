import { useRef } from 'react';
import { AlertTriangle, File, Folder } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import FocusSafeButton from './ui/FocusSafeButton';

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
  const cancelRef = useRef<HTMLButtonElement>(null);

  const TargetIcon = isDirectory ? Folder : File;
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (deleting) return;
    onConfirm();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !deleting) onCancel(); }}>
      <DialogContent initialFocus={cancelRef} className="w-[460px]">
        <form onSubmit={handleSubmit}>
          <div className="flex gap-3 px-5 pt-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-destructive/10">
              <AlertTriangle className="h-5 w-5 text-destructive" />
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-base font-semibold">
                {isDirectory ? '删除文件夹' : '删除文件'}
              </DialogTitle>
              <DialogDescription className="mt-1 break-all text-sm text-muted-foreground">
                确定要永久删除“{name}”吗？此操作无法撤销。
              </DialogDescription>
            </div>
          </div>

          <div className="mx-5 mt-4 flex items-center gap-2 rounded-md bg-muted px-3 py-2">
            <TargetIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span title={path} className="truncate text-xs text-muted-foreground">{path}</span>
          </div>

          {isDirectory && (
            <p className="mx-5 mt-3 text-xs leading-relaxed text-destructive">
              此操作将递归删除其中的所有文件和子文件夹。
            </p>
          )}
          {hasUnsavedChanges && (
            <p className="mx-5 mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              存在未保存的修改，继续删除将永久丢失这些修改。
            </p>
          )}
          {error && (
            <p role="alert" className="mx-5 mt-2 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="mt-5 flex justify-end gap-2 border-t border-border px-5 py-4">
            <FocusSafeButton
              ref={cancelRef}
              type="button"
              disabled={deleting}
              onClick={onCancel}
              variant="ghost"
              size="default"
            >
              取消
            </FocusSafeButton>
            <FocusSafeButton
              type="submit"
              disabled={deleting}
              variant="destructive"
              size="default"
            >
              {deleting ? '正在删除…' : '永久删除'}
            </FocusSafeButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default DeletePathDialog;
