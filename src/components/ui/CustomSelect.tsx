import { useState, type PointerEvent } from 'react';
import {
  Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput,
  ComboboxItem, ComboboxList, ComboboxTrigger, ComboboxValue,
} from './combobox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';

type Option = { value: string; label: string };

interface CustomSelectProps {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  disabled?: boolean;
  placeholder?: string;
  searchable?: boolean;
}

/** Match the query's characters in order, including non-adjacent characters. */
function fuzzyMatch(option: Option, query: string): boolean {
  const q = query.toLowerCase();
  const t = option.label.toLowerCase();
  let qi = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) qi++;
  }
  return qi === q.length;
}

export default function CustomSelect({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  placeholder = '请选择',
  searchable = false,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  // Open synchronously, before WKWebView can consume the click on blur or
  // an immediate Escape reaches the settings dialog during the next frame.
  function toggleOnPress(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || disabled || event.defaultPrevented) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    setOpen((current) => !current);
  }

  function choose(next: string | null) {
    if (!disabled && next !== null && next !== value) onChange(next);
  }

  if (searchable) {
    const searchLabel = ariaLabel ? `搜索${ariaLabel}` : '搜索选项';
    return (
      <Combobox<Option>
        items={options}
        value={selected ?? null}
        disabled={disabled}
        open={open}
        onOpenChange={setOpen}
        autoHighlight
        filter={fuzzyMatch}
        isItemEqualToValue={(option, current) => option.value === current.value}
        onValueChange={(option) => choose(option?.value ?? null)}
      >
        <ComboboxTrigger aria-label={ariaLabel} onPointerDown={toggleOnPress}>
          <ComboboxValue placeholder={placeholder} />
        </ComboboxTrigger>
        <ComboboxContent aria-label={searchLabel}>
          <ComboboxInput aria-label={searchLabel} placeholder="搜索…" />
          <ComboboxEmpty className="text-center text-muted-foreground">
            <div className="px-3 py-2">无匹配结果</div>
          </ComboboxEmpty>
          <ComboboxList>
            {(option: Option) => (
              <ComboboxItem key={option.value} value={option}>{option.label}</ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    );
  }

  return (
    <Select<string>
      items={options}
      value={selected?.value ?? null}
      disabled={disabled}
      open={open}
      onOpenChange={setOpen}
      onValueChange={choose}
    >
      <SelectTrigger aria-label={ariaLabel} onPointerDown={toggleOnPress}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.length === 0 && (
          <div className="px-3 py-2 text-center text-muted-foreground">无匹配结果</div>
        )}
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
