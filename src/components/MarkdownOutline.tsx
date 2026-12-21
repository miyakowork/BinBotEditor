import { useMemo, type ReactNode } from 'react';
import { ListTree } from 'lucide-react';
import { useEditorStore } from '../store/editorStore';
import { useSettingsStore } from '../store/settingsStore';
import { parseMarkdownOutline } from '../utils/markdownOutline';
import FocusSafeNavigationItem from './ui/FocusSafeNavigationItem';

interface MarkdownOutlineProps {
  width?: number;
  content: string;
  documentName: string;
  modeToggle?: ReactNode;
}

function MarkdownOutline({ width, content, documentName, modeToggle }: MarkdownOutlineProps) {
  const setPendingGoToLine = useEditorStore((state) => state.setPendingGoToLine);
  const fontSize = useSettingsStore((state) => state.settings.sidebarFontSize);
  const fontFamily = useSettingsStore((state) => state.settings.sidebarFontFamily);
  const lineHeight = useSettingsStore((state) => state.settings.sidebarLineHeight);
  const indent = useSettingsStore((state) => state.settings.sidebarIndent);
  const items = useMemo(() => parseMarkdownOutline(content), [content]);

  return (
    <aside style={{ width: width ?? 256, fontFamily }} className="flex h-full shrink-0 flex-col overflow-hidden bg-card border-r border-border">
      {modeToggle}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 px-4">
        <span title={documentName} className="truncate text-[13px] font-semibold tracking-[-0.1px] text-foreground">
          {documentName}
        </span>
      </div>

      <nav aria-label="Markdown Outline" className="min-h-0 flex-1 overflow-y-auto py-1 px-1.5 scrollbar-thin">
        {items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-5 text-center text-xs text-muted-foreground">
            <ListTree className="h-5 w-5 text-dim" />
            <span className="text-[13px] font-semibold text-foreground">当前文档没有标题</span>
            <span className="text-[11px] text-dim">用 # 写一个标题，大纲会自动出现在这里</span>
          </div>
        ) : (
          items.map((item, index) => (
            <FocusSafeNavigationItem
              key={`${item.line}-${item.level}-${index}`}
              title={item.text}
              onClick={() => setPendingGoToLine(item.line)}
              style={{ paddingLeft: 8 + (item.level - 1) * indent, fontSize: `${fontSize}px`, lineHeight }}
              className="flex w-full items-center gap-2 rounded py-0.5 pr-2 text-left text-muted-foreground transition-colors duration-[var(--motion-base)] ease-[var(--ease-in-out)] hover:bg-muted hover:text-foreground"
            >
              <span className="shrink-0 w-4 font-mono text-[9.5px] text-dim">H{item.level}</span>
              <span className="truncate">{item.text}</span>
            </FocusSafeNavigationItem>
          ))
        )}
      </nav>
    </aside>
  );
}

export default MarkdownOutline;
