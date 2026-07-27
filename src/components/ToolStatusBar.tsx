import { Cloud, HardDrive, ShieldCheck } from 'lucide-react';
import type { ToolKind } from '../types';

interface ToolStatusBarProps {
  activeTool?: ToolKind;
}

function ToolStatusBar({ activeTool }: ToolStatusBarProps) {
  const isAiTranslation = activeTool === 'translation';
  const isHttpRequest = activeTool === 'http';
  return (
    <div className="flex h-6 shrink-0 select-none items-center justify-between border-t border-gray-200 bg-gray-100 px-3 text-[11px] text-gray-500 transition-colors duration-200 dark:border-[#2d2d2d] dark:bg-[#252526] dark:text-gray-400">
      <span className="flex items-center gap-1.5">
        {isAiTranslation || isHttpRequest
          ? <Cloud className="h-3 w-3 text-brand dark:text-violet-300" />
          : <HardDrive className="h-3 w-3" />}
        {isAiTranslation ? 'AI 翻译' : isHttpRequest ? 'HTTP 请求' : '本地工具'}
      </span>
      <span className="flex items-center gap-1.5">
        <ShieldCheck className="h-3 w-3 text-emerald-500" />
        输入不会保存
      </span>
    </div>
  );
}

export default ToolStatusBar;
