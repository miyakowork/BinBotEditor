import FocusSafeButton from './ui/FocusSafeButton';

interface MarkdownViewSwitchProps {
  preview: boolean;
  onChange: (preview: boolean) => void;
}

/** 内容区右上角悬浮的代码 / 预览开关：关 = 代码模式，开 = 预览模式。 */
function MarkdownViewSwitch({ preview, onChange }: MarkdownViewSwitchProps) {
  return (
    <FocusSafeButton
      role="switch"
      aria-checked={preview}
      aria-label="预览模式"
      title={preview ? '切换到代码模式' : '切换到预览模式'}
      onClick={() => onChange(!preview)}
      variant="plain" size="plain"
      className="press-key absolute right-3 top-2.5 z-20 inline-flex h-[30px] items-center gap-2 rounded border border-input bg-card px-2.5 text-xs text-foreground shadow-[var(--floating-shadow)] hover:border-muted-foreground/50"
    >
      <span>预览</span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border transition-colors duration-[var(--motion-base)] ease-[var(--ease-in-out)] ${
          preview ? 'border-primary bg-primary' : 'border-input bg-transparent'
        }`}
      >
        <i
          className={`block h-3 w-3 rounded-full transition-transform duration-[140ms] ease-[var(--ease-spring)] ${
            preview
              ? 'translate-x-[15px] bg-primary-foreground'
              : 'translate-x-0.5 bg-muted-foreground'
          }`}
        />
      </span>
    </FocusSafeButton>
  );
}

export default MarkdownViewSwitch;
