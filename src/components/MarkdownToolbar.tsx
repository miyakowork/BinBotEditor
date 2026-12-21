interface MarkdownToolbarProps {
  content?: string;
}

function countWords(text: string): number {
  return (text.match(/[\u3400-\u9fff]|[A-Za-z0-9_]+/g) ?? []).length;
}

function MarkdownToolbar({ content = '' }: MarkdownToolbarProps) {
  const words = countWords(content);
  const chars = content.replace(/\s/g, '').length;

  return (
    <div className="flex min-h-9 shrink-0 items-center gap-1.5 border-b border-border bg-card px-3">
      <span className="mr-1 font-mono text-[9.5px] font-medium leading-none tracking-[1.4px] text-dim">
        MARKDOWN
      </span>
      <span className="ml-auto font-mono text-[10.5px] text-dim">
        {words.toLocaleString('en-US')} 词 · {chars.toLocaleString('en-US')} 字符
      </span>
    </div>
  );
}

export default MarkdownToolbar;
