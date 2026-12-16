import { useRef } from 'react';
import { FileWarning } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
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
  const dialogRef = useRef<HTMLDivElement>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!saving) onSave();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onCancel(); }}>
      <DialogContent ref={dialogRef} initialFocus={dialogRef} className="w-[460px]">
        <form onSubmit={handleSubmit}>
          <div className="flex gap-3 px-5 pt-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-500/15">
              <FileWarning className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-base font-semibold">
                是否保存更改？
              </DialogTitle>
              <DialogDescription className="mt-1 break-all text-sm leading-relaxed text-muted-foreground">
                是否保存“{name}”？关闭后，未保存的内容将丢失。
              </DialogDescription>
            </div>
          </div>

          {error && (
            <p role="alert" className="mx-5 mt-4 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="mt-5 flex items-center justify-end gap-2 border-t border-border px-5 py-4">
            <FocusSafeButton
              type="button"
              disabled={saving}
              onClick={onDiscard}
              variant="ghost"
              size="default"
              className="mr-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              不保存
            </FocusSafeButton>
            <FocusSafeButton
              type="button"
              disabled={saving}
              onClick={onCancel}
              variant="ghost"
              size="default"
            >
              取消
            </FocusSafeButton>
            <FocusSafeButton
              type="submit"
              disabled={saving}
              variant="default"
              size="default"
            >
              {saving ? '正在保存…' : '保存'}
            </FocusSafeButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default SaveChangesDialog;
