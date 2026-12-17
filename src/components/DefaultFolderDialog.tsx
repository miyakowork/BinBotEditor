import { useRef } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import FocusSafeButton from './ui/FocusSafeButton';

interface DefaultFolderDialogProps {
  /** 用户点击“选择文件夹”时触发（在父组件里弹出系统选择器并保存/打开）。 */
  onSelectFolder: () => void;
  /** 用户点击“暂不设置”、按 Escape 或点击遮罩时触发。 */
  onSkip: () => void;
}

/**
 * 首次启动且未配置默认工作目录时的居中引导弹窗。
 */
function DefaultFolderDialog({ onSelectFolder, onSkip }: DefaultFolderDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onSkip(); }}>
      <DialogContent initialFocus={cancelRef} className="w-[420px]">
        <div className="px-5 pt-5">
          <DialogTitle className="text-[15px] font-semibold">
            设置默认工作目录
          </DialogTitle>
          <DialogDescription className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            你还没有设置默认工作目录。设置后，每次启动 BinBot Editor
            会自动为你打开这个文件夹，省去反复手动打开的步骤。
          </DialogDescription>
          <p className="mt-2.5 text-xs text-muted-foreground">
            稍后也可在「设置 · 文件」中修改
          </p>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-border px-5 py-3.5">
          <FocusSafeButton
            ref={cancelRef}
            onClick={onSkip}
            variant="ghost"
            size="default"
          >
            暂不设置
          </FocusSafeButton>
          <FocusSafeButton
            onClick={onSelectFolder}
            variant="default"
            size="default"
          >
            选择文件夹
          </FocusSafeButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default DefaultFolderDialog;
