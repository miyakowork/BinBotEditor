import { useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { eventToAccel, formatAccel } from '../../utils/shortcuts';
import { watchRecordedShortcut } from '../../utils/windowShortcut';
import FocusSafeButton from './FocusSafeButton';

interface ShortcutRecorderProps {
  label: string;
  value: string;
  defaultValue: string;
  global: boolean;
  disabled: boolean;
  /** 成功时返回 null，失败时给出提示并保留旧绑定。 */
  onChange: (accel: string) => Promise<string | null>;
}

export default function ShortcutRecorder({
  label,
  value,
  defaultValue,
  global,
  disabled,
  onChange,
}: ShortcutRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const pending = useRef(false);

  const cancel = () => {
    setRecording(false);
    setError(null);
  };

  const submit = async (accel: string) => {
    if (pending.current) return;
    pending.current = true;
    try {
      const message = await onChange(accel);
      setError(message);
      if (!message) setRecording(false);
    } finally {
      pending.current = false;
    }
  };

  // 父组件更新时不重复开启原生录制，也不丢弃尚未松开的组合键。
  const submitRef = useRef(submit);
  useEffect(() => { submitRef.current = submit; });

  useEffect(() => {
    if (!recording) return;

    let held: string | null = null;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (pending.current || e.repeat || e.isComposing) return;
      if (e.key === 'Escape') {
        cancel();
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        held = null;
        void submitRef.current('');
        return;
      }
      const accel = eventToAccel(e, global);
      if (!accel) return;
      // 松开组合键后才向系统注册，避免长按的重复事件立刻隐藏窗口。
      if (global) held = accel;
      else void submitRef.current(accel);
    };
    const onKeyUp = () => {
      if (!held) return;
      void submitRef.current(held);
      held = null;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) cancel();
    };

    // 已被系统注册的组合键可能不会到达 WebView。
    const unwatch = watchRecordedShortcut((accel) => void submitRef.current(accel));
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('blur', cancel);
    return () => {
      unwatch();
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('blur', cancel);
    };
  }, [recording, global]);

  return (
    <div ref={root} className="flex shrink-0 items-center gap-1.5">
      {error && (
        <span role="alert" className="max-w-[140px] text-right text-[11px] leading-tight text-destructive">
          {error}
        </span>
      )}
      <FocusSafeButton
        aria-label={`${label}，${recording ? '按下快捷键' : formatAccel(value)}`}
        disabled={disabled}
        onClick={() => {
          setError(null);
          setRecording(true);
        }}
        className={`press-key min-w-[92px] px-2.5 py-1 text-xs font-mono rounded border text-center ${
          recording
            ? 'border-primary text-primary ring-2 ring-primary/25'
            : value
              ? 'border-input text-foreground hover:border-muted-foreground/60'
              : 'border-dashed border-input bg-transparent text-dim hover:border-muted-foreground/60'
        }`}
      >
        {recording ? '按下快捷键…' : formatAccel(value)}
      </FocusSafeButton>
      {value !== defaultValue && (
        <FocusSafeButton
          disabled={disabled}
          onClick={() => void submit(defaultValue)}
          title="恢复默认"
          variant="ghost" size="icon" className="size-6"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </FocusSafeButton>
      )}
      {recording && (
        <FocusSafeButton
          disabled={disabled}
          onClick={cancel}
          title="取消"
          variant="ghost" size="icon" className="size-6"
        >
          <X className="w-3.5 h-3.5" />
        </FocusSafeButton>
      )}
    </div>
  );
}
