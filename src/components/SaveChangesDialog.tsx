import { useRef } from 'react';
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
          <div className="px-5 pt-5">
            <DialogTitle className="text-[15px] font-semibold">
              是否保存更改？
            </DialogTitle>
            <DialogDescription className="mt-2 break-all text-[13px] leading-relaxed text-muted-foreground">
              是否保存“{name}”？关闭后，未保存的内容将丢失。
            </DialogDescription>
          </div>

          {error && (
            <p role="alert" className="mx-5 mt-4 rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="mt-5 flex items-center justify-end gap-2 border-t border-border px-5 py-3.5">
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
