import FocusSafeButton from './ui/FocusSafeButton';

interface EditorViewSwitchProps {
  label: string;
  ariaLabel?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function EditorViewSwitch({ label, ariaLabel = label, checked, onChange }: EditorViewSwitchProps) {
  return (
    <FocusSafeButton
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      title={(checked ? '关闭' : '开启') + label}
      onClick={() => onChange(!checked)}
      variant="plain" size="plain"
      className="editor-view-switch press-key inline-flex h-[30px] items-center gap-2 rounded border border-input bg-card px-2.5 text-xs text-foreground hover:border-muted-foreground/50"
    >
      <span>{label}</span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border transition-colors duration-[var(--motion-base)] ease-[var(--ease-in-out)] ${
          checked ? 'border-primary bg-primary' : 'border-input bg-transparent'
        }`}
      >
        <i
          className={`block h-3 w-3 rounded-full transition-transform duration-[140ms] ease-[var(--ease-spring)] ${
            checked
              ? 'translate-x-[15px] bg-primary-foreground'
              : 'translate-x-0.5 bg-muted-foreground'
          }`}
        />
      </span>
    </FocusSafeButton>
  );
}

export default EditorViewSwitch;
