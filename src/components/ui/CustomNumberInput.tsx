import { useEffect, useState } from 'react';
import { Input } from './input';

interface NumberInputProps {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  inputId?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export default function CustomNumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  inputId,
  ariaLabel,
  disabled,
}: NumberInputProps) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commitDraft = () => {
    const parsed = Number(draft);
    if (draft === '' || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }

    const normalized = Math.min(max, Math.max(min, parsed));
    setDraft(String(normalized));
    if (normalized !== value) onChange(normalized);
  };

  return (
    <div className="flex items-center gap-1">
      <Input
        id={inputId}
        aria-label={ariaLabel}
        disabled={disabled}
        type="number"
        value={draft}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          if (raw === '') return;

          const parsed = Number(raw);
          if (Number.isFinite(parsed) && parsed >= min && parsed <= max) onChange(parsed);
        }}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        className="h-8 w-16 px-2 text-sm tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
    </div>
  );
}
