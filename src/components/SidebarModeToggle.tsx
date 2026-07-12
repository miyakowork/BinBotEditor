import { Files, ListTree } from 'lucide-react';
import FocusSafeButton from './ui/FocusSafeButton';
import Tooltip from './ui/Tooltip';

interface SidebarModeToggleProps {
  mode: 'files' | 'outline';
  onChange: (mode: 'files' | 'outline') => void;
}

function SidebarModeToggle({ mode, onChange }: SidebarModeToggleProps) {
  const buttonClass = (active: boolean) => `flex h-6 w-6 items-center justify-center rounded transition-colors ${
    active
      ? 'bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-300'
      : 'text-gray-400 hover:bg-gray-200 hover:text-gray-700 dark:text-gray-500 dark:hover:bg-[#3a3a3a] dark:hover:text-gray-200'
  }`;

  return (
    <div className="flex items-center gap-0.5 rounded-md bg-gray-200/50 p-0.5 dark:bg-[#1e1e1e]">
      <Tooltip content="文件树">
        <FocusSafeButton aria-label="文件树" aria-pressed={mode === 'files'} onClick={() => onChange('files')} className={buttonClass(mode === 'files')}>
          <Files className="h-3.5 w-3.5" />
        </FocusSafeButton>
      </Tooltip>
      <Tooltip content="Outline">
        <FocusSafeButton aria-label="Outline" aria-pressed={mode === 'outline'} onClick={() => onChange('outline')} className={buttonClass(mode === 'outline')}>
          <ListTree className="h-3.5 w-3.5" />
        </FocusSafeButton>
      </Tooltip>
    </div>
  );
}

export default SidebarModeToggle;
