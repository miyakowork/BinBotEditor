interface CustomSliderProps {
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  label?: string;
  unit?: string;
}

export default function CustomSlider({ min, max, step, value, onChange, unit = '' }: CustomSliderProps) {
  const percent = ((value - min) / (max - min)) * 100;

  return (
    <div className="flex items-center gap-2">
      {/* Track container */}
      <div className="relative w-40 h-5 flex items-center">
        {/* Background track */}
        <div className="absolute inset-x-0 h-1.5 rounded-full bg-gray-200 dark:bg-gray-600" />
        {/* Filled track */}
        <div
          className="absolute h-1.5 rounded-full bg-blue-500 dark:bg-blue-400 transition-[width] duration-75"
          style={{ width: `${percent}%` }}
        />
        {/* Native range (transparent, for interaction) */}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="absolute inset-0 w-full appearance-none bg-transparent cursor-pointer
            [&::-webkit-slider-thumb]:appearance-none
            [&::-webkit-slider-thumb]:w-3.5
            [&::-webkit-slider-thumb]:h-3.5
            [&::-webkit-slider-thumb]:rounded-full
            [&::-webkit-slider-thumb]:bg-white
            [&::-webkit-slider-thumb]:shadow-md
            [&::-webkit-slider-thumb]:border
            [&::-webkit-slider-thumb]:border-gray-300
            [&::-webkit-slider-thumb]:dark:border-gray-500
            [&::-webkit-slider-thumb]:transition-shadow
            [&::-webkit-slider-thumb]:duration-150
            [&::-webkit-slider-thumb]:hover:shadow-lg
            [&::-webkit-slider-thumb]:active:shadow-lg
            [&::-webkit-slider-thumb]:active:ring-2
            [&::-webkit-slider-thumb]:active:ring-blue-400/40
            [&::-moz-range-thumb]:w-3.5
            [&::-moz-range-thumb]:h-3.5
            [&::-moz-range-thumb]:rounded-full
            [&::-moz-range-thumb]:bg-white
            [&::-moz-range-thumb]:shadow-md
            [&::-moz-range-thumb]:border
            [&::-moz-range-thumb]:border-gray-300
            [&::-moz-range-thumb]:dark:border-gray-500
            [&::-moz-range-track]:bg-transparent
            [&::-webkit-slider-runnable-track]:bg-transparent
          "
        />
      </div>
      {/* Value display */}
      <span className="text-xs text-gray-500 dark:text-gray-400 w-10 text-right tabular-nums">
        {Number.isInteger(step) ? value : value.toFixed(1)}{unit}
      </span>
    </div>
  );
}
