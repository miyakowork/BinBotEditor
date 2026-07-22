import { HardDrive, ShieldCheck } from 'lucide-react';

function ToolStatusBar() {
  return (
    <div className="flex h-6 shrink-0 select-none items-center justify-between border-t border-gray-200 bg-gray-100 px-3 text-[11px] text-gray-500 transition-colors duration-200 dark:border-[#2d2d2d] dark:bg-[#252526] dark:text-gray-400">
      <span className="flex items-center gap-1.5">
        <HardDrive className="h-3 w-3" />
        本地工具
      </span>
      <span className="flex items-center gap-1.5">
        <ShieldCheck className="h-3 w-3 text-emerald-500" />
        输入不会保存
      </span>
    </div>
  );
}

export default ToolStatusBar;
