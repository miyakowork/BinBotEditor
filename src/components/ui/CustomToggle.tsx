import { Switch } from './switch';

interface CustomToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  accessibleLabel?: string;
  disabled?: boolean;
}

export default function CustomToggle({ checked, onChange, accessibleLabel, disabled }: CustomToggleProps) {
  return (
    <Switch
      checked={checked}
      onCheckedChange={onChange}
      aria-label={accessibleLabel}
      disabled={disabled}
    />
  );
}
