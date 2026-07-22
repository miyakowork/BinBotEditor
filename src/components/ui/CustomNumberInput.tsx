import { useEffect, useState, type Ref } from 'react';

interface NumberInputProps {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  inputId?: string;
  ariaLabel?: string;
  inputRef?: Ref<HTMLInputElement>;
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
  inputRef,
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
      <input
        ref={inputRef}
        id={inputId}
        aria-label={ariaLabel}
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
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        className="w-16 px-2 py-1 text-sm rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 focus:border-brand dark:focus:border-brand focus:outline-none transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      {unit && <span className="text-xs text-gray-500 dark:text-gray-400">{unit}</span>}
    </div>
  );
}
