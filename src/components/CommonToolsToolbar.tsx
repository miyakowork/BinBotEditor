import { Clock3, Cloud, Globe2, KeyRound, Languages, ShieldCheck, TerminalSquare } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ToolKind } from '../types';
import FocusSafeButton from './ui/FocusSafeButton';

interface CommonToolsToolbarProps {
  activeTool: ToolKind;
  onToolChange: (tool: ToolKind) => void;
}

export const COMMON_TOOLS: Array<{
  id: ToolKind;
  label: string;
  description: string;
  icon: LucideIcon;
}> = [
  { id: 'time', label: '时间工具', description: '时间戳转换与格式化', icon: Clock3 },
  { id: 'curl', label: 'cURL 解析', description: '只解析，不发送请求', icon: TerminalSquare },
  { id: 'http', label: 'HTTP 请求', description: '导入 cURL 或手动构建并显式发送', icon: Globe2 },
  { id: 'crypto', label: '编码与加密', description: 'Base64、摘要与 AES-GCM 本地处理', icon: KeyRound },
  { id: 'translation', label: '翻译', description: '使用自备 API Key 的 AI 翻译', icon: Languages },
];

function CommonToolsToolbar({ activeTool, onToolChange }: CommonToolsToolbarProps) {
  const isNetworkTool = activeTool === 'translation' || activeTool === 'http';
  const toolButtonClass = (active: boolean) => `flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 ${
    active
      ? 'bg-white text-brand shadow-sm dark:bg-brand/25 dark:text-violet-100 dark:shadow-none'
      : 'text-brand hover:bg-white/70 hover:text-brand-strong dark:text-violet-300 dark:hover:bg-brand/15 dark:hover:text-violet-100'
  }`;

  return (
    <div
      role="toolbar"
      aria-label="常用工具选择"
      className="flex min-h-9 shrink-0 items-center gap-0.5 border-b border-brand/20 bg-brand/5 px-2 dark:border-brand/25 dark:bg-brand/10"
    >
      <span className="mr-1.5 rounded-sm bg-brand px-1.5 py-0.5 text-[9px] font-bold tracking-[0.14em] text-white">TOOLS</span>
      <div role="group" aria-label="工具类型" className="flex items-center gap-0.5 rounded-md bg-brand/10 p-0.5 dark:bg-black/20">
        {COMMON_TOOLS.map(({ id, label, description, icon: Icon }) => (
          <FocusSafeButton
            key={id}
            type="button"
            aria-label={label}
            aria-pressed={activeTool === id}
            title={`${label}：${description}`}
            onClick={() => onToolChange(id)}
            className={toolButtonClass(activeTool === id)}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </FocusSafeButton>
        ))}
      </div>
      <span className={`ml-auto inline-flex shrink-0 items-center gap-1.5 pl-3 text-[10px] font-medium ${
        isNetworkTool
          ? 'text-brand dark:text-violet-200'
          : 'text-emerald-700 dark:text-emerald-300'
      }`}>
        {isNetworkTool
          ? <Cloud className="h-3.5 w-3.5" />
          : <ShieldCheck className="h-3.5 w-3.5" />}
        {activeTool === 'translation' ? 'AI 联网处理' : activeTool === 'http' ? '显式联网请求' : '仅本地处理'}
      </span>
    </div>
  );
}

export default CommonToolsToolbar;
