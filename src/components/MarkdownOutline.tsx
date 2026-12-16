import { useMemo } from 'react';
import { Hash } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { parseMarkdownOutline } from '../utils/markdownOutline';
import FocusSafeNavigationItem from './ui/FocusSafeNavigationItem';

interface MarkdownOutlineProps {
  width?: number;
  content: string;
  documentName: string;
}

function MarkdownOutline({ width, content, documentName }: MarkdownOutlineProps) {
  const setPendingGoToLine = useEditorStore((state) => state.setPendingGoToLine);
  const fontSize = useSettingsStore((state) => state.settings.sidebarFontSize);
  const fontFamily = useSettingsStore((state) => state.settings.sidebarFontFamily);
  const lineHeight = useSettingsStore((state) => state.settings.sidebarLineHeight);
  const indent = useSettingsStore((state) => state.settings.sidebarIndent);
  const items = useMemo(() => parseMarkdownOutline(content), [content]);

  return (
    <aside style={{ width: width ?? 240, fontFamily }} className="flex h-full shrink-0 flex-col bg-sidebar transition-colors duration-200">
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        <span title={documentName} className="truncate text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Outline · {documentName}
        </span>
      </div>

      <nav aria-label="Markdown Outline" className="min-h-0 flex-1 overflow-y-auto py-1 scrollbar-thin">
        {items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-5 text-center text-xs text-muted-foreground">
            <Hash className="h-5 w-5 opacity-60" />
            <span>当前文档没有标题</span>
          </div>
        ) : (
          items.map((item, index) => (
            <FocusSafeNavigationItem
              key={`${item.line}-${item.level}-${index}`}
              title={item.text}
              onClick={() => setPendingGoToLine(item.line)}
              style={{ paddingLeft: 8 + (item.level - 1) * indent, fontSize: `${fontSize}px`, lineHeight }}
              className="flex w-full items-center gap-1.5 py-0.5 pr-2 text-left text-sidebar-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <span className="shrink-0 text-[10px] text-muted-foreground">H{item.level}</span>
              <span className="truncate">{item.text}</span>
            </FocusSafeNavigationItem>
          ))
        )}
      </nav>
    </aside>
  );
}

export default MarkdownOutline;
