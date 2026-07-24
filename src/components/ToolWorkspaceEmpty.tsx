import { Blocks, Plus, ShieldCheck } from 'lucide-react';
import FocusSafeButton from './ui/FocusSafeButton';

interface ToolWorkspaceEmptyProps {
  onNewTool: () => void;
}

function ToolWorkspaceEmpty({ onNewTool }: ToolWorkspaceEmptyProps) {
  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-white px-6 text-gray-700 dark:bg-[#1e1e1e] dark:text-gray-300">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-72 w-72 rounded-full bg-brand/[0.055] blur-3xl dark:bg-violet-400/[0.045]"
      />
      <div className="relative flex max-w-sm flex-col items-center text-center animate-fade-in">
        <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-brand/15 bg-brand/[0.07] text-brand shadow-[0_12px_40px_rgba(112,71,232,0.08)] dark:border-violet-300/10 dark:bg-violet-300/[0.07] dark:text-violet-300">
          <Blocks className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-semibold tracking-tight text-gray-900 dark:text-gray-100">
          工具工作区
        </h2>
        <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
          每个工具标签都拥有独立的输入和结果，关闭应用后不会保留。
        </p>
        <FocusSafeButton
          type="button"
          onClick={onNewTool}
          className="mt-6 inline-flex h-9 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2 dark:ring-offset-[#1e1e1e]"
        >
          <Plus className="h-4 w-4" />
          新建工具标签
        </FocusSafeButton>
        <span className="mt-4 inline-flex items-center gap-1.5 text-[11px] text-gray-400 dark:text-gray-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          工具输入仅保存在当前内存中
        </span>
      </div>
    </div>
  );
}

export default ToolWorkspaceEmpty;
