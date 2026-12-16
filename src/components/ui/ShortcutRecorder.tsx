import { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { eventToAccel, formatAccel } from '../../utils/shortcuts';
import FocusSafeButton from './FocusSafeButton';

interface ShortcutRecorderProps {
  /** 当前加速键字符串（空字符串表示未绑定）。 */
  value: string;
  /** 是否与默认值不同（用于显示重置按钮）。 */
  isModified: boolean;
  /** 录制到新组合时回调；返回错误信息（如冲突）则保持录制态并提示。 */
  onChange: (accel: string) => string | null;
  /** 重置为默认绑定。 */
  onReset: () => void;
}

/**
 * 快捷键录制控件：点击进入录制态，按下组合键即捕获；
 * Esc 取消，Backspace/Delete 清除绑定。支持展示冲突错误。
 */
export default function ShortcutRecorder({
  value,
  isModified,
  onChange,
  onReset,
}: ShortcutRecorderProps) {
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!recording) return;

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      // Esc 取消录制。
      if (e.key === 'Escape') {
        setRecording(false);
        setError(null);
        return;
      }
      // Backspace / Delete 清除绑定。
      if (e.key === 'Backspace' || e.key === 'Delete') {
        const err = onChange('');
        if (err) {
          setError(err);
        } else {
          setRecording(false);
          setError(null);
        }
        return;
      }

      const accel = eventToAccel(e);
      if (!accel) return; // 仅按下修饰键，继续等待主键。

      const err = onChange(accel);
      if (err) {
        setError(err);
      } else {
        setRecording(false);
        setError(null);
      }
    };

    // 捕获阶段监听，抢在其它全局快捷键处理之前拦截。
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [recording, onChange]);

  const startRecording = () => {
    setError(null);
    setRecording(true);
  };

  return (
    <div className="flex items-center gap-1.5">
      {error && (
        <span className="text-[11px] text-destructive max-w-[140px] text-right leading-tight">
          {error}
        </span>
      )}
      <FocusSafeButton
        onClick={startRecording}
        onBlur={() => {
          setRecording(false);
          setError(null);
        }}
        className={`min-w-[92px] px-2.5 py-1 text-xs font-mono rounded border text-center transition-colors duration-100 ${
          recording
            ? 'border-ring bg-accent text-primary animate-pulse'
            : value
              ? 'border-border bg-secondary text-foreground hover:border-ring'
              : 'border-dashed border-input bg-transparent text-muted-foreground hover:border-ring'
        }`}
      >
        {recording ? '按下快捷键…' : formatAccel(value)}
      </FocusSafeButton>
      {isModified && (
        <FocusSafeButton
          onClick={onReset}
          title="恢复默认"
          variant="ghost" size="icon" className="size-6"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </FocusSafeButton>
      )}
      {recording && (
        <FocusSafeButton
          onClick={() => {
            setRecording(false);
            setError(null);
          }}
          title="取消"
          variant="ghost" size="icon" className="size-6"
        >
          <X className="w-3.5 h-3.5" />
        </FocusSafeButton>
      )}
    </div>
  );
}
