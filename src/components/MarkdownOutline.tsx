import { useMemo } from 'react';
import { Hash } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { parseMarkdownOutline } from '../utils/markdownOutline';
import FocusSafeButton from './ui/FocusSafeButton';
import SidebarModeToggle from './SidebarModeToggle';

interface MarkdownOutlineProps {
  width?: number;
  content: string;
  documentName: string;
  onShowFiles: () => void;
}

function MarkdownOutline({ width, content, documentName, onShowFiles }: MarkdownOutlineProps) {
  const setPendingGoToLine = useEditorStore((state) => state.setPendingGoToLine);
  const fontSize = useSettingsStore((state) => state.settings.sidebarFontSize);
  const fontFamily = useSettingsStore((state) => state.settings.sidebarFontFamily);
  const lineHeight = useSettingsStore((state) => state.settings.sidebarLineHeight);
  const indent = useSettingsStore((state) => state.settings.sidebarIndent);
  const items = useMemo(() => parseMarkdownOutline(content), [content]);

  return (
    <aside style={{ width: width ?? 240, fontFamily }} className="flex h-full shrink-0 flex-col bg-gray-100 transition-colors duration-200 dark:bg-[#252526]">
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-gray-200 px-3 dark:border-[#2d2d2d]">
        <span title={documentName} className="truncate text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Outline · {documentName}
        </span>
        <SidebarModeToggle mode="outline" onChange={(mode) => { if (mode === 'files') onShowFiles(); }} />
      </div>

      <nav aria-label="Markdown Outline" className="min-h-0 flex-1 overflow-y-auto py-1 scrollbar-thin">
        {items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-5 text-center text-xs text-gray-400 dark:text-gray-500">
            <Hash className="h-5 w-5 opacity-60" />
            <span>当前文档没有标题</span>
          </div>
        ) : (
          items.map((item, index) => (
            <FocusSafeButton
              key={`${item.line}-${item.level}-${index}`}
              data-file-tree-item
              title={item.text}
              onClick={() => setPendingGoToLine(item.line)}
              style={{ paddingLeft: 8 + (item.level - 1) * indent, fontSize: `${fontSize}px`, lineHeight }}
              className="flex w-full items-center gap-1.5 py-0.5 pr-2 text-left text-gray-600 transition-colors hover:bg-gray-200/70 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-[#2a2a2b] dark:hover:text-gray-100"
            >
              <span className="shrink-0 text-[10px] text-gray-400 dark:text-gray-600">H{item.level}</span>
              <span className="truncate">{item.text}</span>
            </FocusSafeButton>
          ))
        )}
      </nav>
    </aside>
  );
}

export default MarkdownOutline;
