import { Slider } from './slider';

interface CustomSliderProps {
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  label?: string;
  unit?: string;
  disabled?: boolean;
}

export default function CustomSlider({
  min, max, step, value, onChange, label, unit = '', disabled,
}: CustomSliderProps) {
  const displayValue = `${Number.isInteger(step) ? value : value.toFixed(1)}${unit}`;

  return (
    <div className="flex items-center gap-2">
      <Slider
        className="w-40"
        min={min}
        max={max}
        step={step}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        aria-label={label}
        aria-valuetext={displayValue}
      />
      <span aria-hidden className="w-10 text-right text-xs tabular-nums text-muted-foreground">
        {displayValue}
      </span>
    </div>
  );
}
