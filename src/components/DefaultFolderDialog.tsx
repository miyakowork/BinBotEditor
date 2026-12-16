import { useRef } from 'react';
import { FolderOpen } from 'lucide-react';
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
 * 使用应用统一的圆角、边框、遮罩与按钮视觉风格。
 */
function DefaultFolderDialog({ onSelectFolder, onSkip }: DefaultFolderDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onSkip(); }}>
      <DialogContent initialFocus={cancelRef} className="w-[420px]">
        {/* 图标 + 标题 */}
        <div className="flex flex-col items-center px-6 pt-7 pb-2 text-center">
          <div className="flex items-center justify-center w-12 h-12 rounded-full bg-primary/10 mb-3">
            <FolderOpen className="w-6 h-6 text-primary" />
          </div>
          <DialogTitle className="text-base font-semibold">
            设置默认工作目录
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm text-muted-foreground leading-relaxed">
            你还没有设置默认工作目录。设置后，每次启动 BinBot Editor
            会自动为你打开这个文件夹，省去反复手动打开的步骤。
          </DialogDescription>
        </div>

        {/* 操作按钮 */}
        <div className="flex items-center justify-center gap-2 px-6 py-4 mt-2">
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
            <FolderOpen className="w-4 h-4" />
            选择文件夹
          </FocusSafeButton>
        </div>

        {/* 提示：稍后可在设置中修改 */}
        <div className="px-6 pb-4 -mt-1 text-center text-xs text-muted-foreground">
          稍后也可在「设置 · 文件」中随时修改
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default DefaultFolderDialog;
