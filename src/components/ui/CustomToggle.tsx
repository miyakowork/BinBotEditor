interface CustomToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  accessibleLabel?: string;
}

export default function CustomToggle({ checked, onChange, accessibleLabel }: CustomToggleProps) {
  return (
    <FocusSafeButton
      onClick={() => onChange(!checked)}
      role="switch"
      aria-checked={checked}
      aria-label={accessibleLabel}
      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/50 ${
        checked
          ? 'bg-blue-500 dark:bg-blue-400'
          : 'bg-gray-300 dark:bg-gray-600'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform duration-200 ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </FocusSafeButton>
  );
}
import FocusSafeButton from './FocusSafeButton';
