import { useRef } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';
import FocusSafeButton from './ui/FocusSafeButton';

interface Props {
  subject: string;
  onAnswer: (confirmed: boolean) => void;
}

export default function TerminalCloseDialog({ subject, onAnswer }: Props) {
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open onOpenChange={open => { if (!open) onAnswer(false); }}>
      <DialogContent data-terminal-dialog="" initialFocus={cancel} className="w-[420px]">
        <div className="px-5 pt-5">
          <DialogTitle className="text-[15px] font-semibold">关闭终端？</DialogTitle>
          <DialogDescription className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            {subject}仍在运行。关闭会结束会话，正在执行的任务可能中断。
          </DialogDescription>
        </div>
        <div className="mt-5 flex items-center justify-end gap-2 border-t border-border px-5 py-3.5">
          <FocusSafeButton ref={cancel} variant="ghost" size="default" onClick={() => onAnswer(false)}>
            取消
          </FocusSafeButton>
          <FocusSafeButton variant="destructive" size="default" onClick={() => onAnswer(true)}>
            结束并关闭
          </FocusSafeButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
