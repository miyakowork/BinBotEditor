import { useEffect, useRef, useState } from 'react';
import { MOTION_TOKENS } from '../theme/tokens';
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

// Motion Spec v1 #13：永久删除 = 600ms 线性长按确认，提前松手抖动 80ms ×2 + 180ms 复位。
const HOLD_MS = Number.parseInt(MOTION_TOKENS['motion-hold'], 10) || 600;
const SHAKE_MS = 180;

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
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmingRef = useRef(false);
  const [holding, setHolding] = useState(false);
  const [shaking, setShaking] = useState(false);

  useEffect(() => () => {
    if (holdTimerRef.current !== null) clearTimeout(holdTimerRef.current);
    if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
  }, []);

  // 删除失败后 deleting 回到 false，允许重新长按确认。
  useEffect(() => {
    if (!deleting) confirmingRef.current = false;
  }, [deleting]);

  const confirmNow = () => {
    if (deleting || confirmingRef.current) return;
    confirmingRef.current = true;
    if (holdTimerRef.current !== null) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHolding(false);
    setShaking(false);
    onConfirm();
  };

  const startHold = () => {
    if (deleting || confirmingRef.current || holdTimerRef.current !== null) return;
    if (shakeTimerRef.current !== null) {
      clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
    setShaking(false);
    setHolding(true);
    holdTimerRef.current = setTimeout(() => {
      holdTimerRef.current = null;
      confirmNow();
    }, HOLD_MS);
  };

  const cancelHold = () => {
    if (holdTimerRef.current === null) return;
    clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
    setHolding(false);
    setShaking(true);
    shakeTimerRef.current = setTimeout(() => {
      shakeTimerRef.current = null;
      setShaking(false);
    }, SHAKE_MS);
  };

  const handleConfirmActivate = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (deleting) return;
    // 指针按压（FocusSafeButton 在 pointerdown 激活）走长按；键盘激活直接确认。
    if ((event.nativeEvent as Event).type === 'pointerdown') {
      startHold();
      return;
    }
    confirmNow();
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (deleting) return;
    confirmNow();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !deleting) onCancel(); }}>
      <DialogContent initialFocus={cancelRef} className="w-[460px]">
        <form onSubmit={handleSubmit}>
          <div className="px-5 pt-5">
            <DialogTitle className="text-[15px] font-semibold">
              {isDirectory ? '删除文件夹' : '删除文件'}
            </DialogTitle>
            <DialogDescription className="mt-2 break-all text-[13px] leading-relaxed text-muted-foreground">
              确定要永久删除“{name}”吗？此操作无法撤销。
            </DialogDescription>
            <p title={path} className="mt-2.5 truncate font-mono text-[11.5px] text-muted-foreground">{path}</p>
          </div>

          {isDirectory && (
            <p className="mx-5 mt-3 text-xs leading-relaxed text-destructive">
              此操作将递归删除其中的所有文件和子文件夹。
            </p>
          )}
          {hasUnsavedChanges && (
            <p className="mx-5 mt-3 text-xs leading-relaxed text-foreground">
              存在未保存的修改，继续删除将永久丢失这些修改。
            </p>
          )}
          {error && (
            <p role="alert" className="mx-5 mt-3 rounded border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="mt-5 flex items-center justify-end gap-2 border-t border-border px-5 py-3.5">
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
            <span className={`inline-flex ${shaking ? 'animate-hold-shake' : ''}`}>
              <FocusSafeButton
                type="submit"
                disabled={deleting}
                variant="destructive"
                size="default"
                title="按住 600ms 以确认永久删除"
                onClick={handleConfirmActivate}
                onPointerUp={cancelHold}
                onPointerLeave={cancelHold}
                onPointerCancel={cancelHold}
                className="relative overflow-hidden"
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 origin-left bg-destructive/25 ease-linear ${
                    holding
                      ? 'scale-x-100 transition-transform duration-[var(--motion-hold)]'
                      : 'scale-x-0 transition-transform duration-[180ms]'
                  }`}
                />
                <span className="relative">{deleting ? '正在删除…' : '永久删除'}</span>
              </FocusSafeButton>
            </span>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default DeletePathDialog;
