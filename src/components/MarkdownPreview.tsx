import { useMemo, type ReactNode } from 'react';
import {
  parseMarkdownPreview,
  type MarkdownBlock,
  type MarkdownInline,
} from '../editor/markdownPreview';

function renderInline(nodes: MarkdownInline[], prefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${prefix}-${index}`;
    switch (node.kind) {
      case 'text':
        return node.text;
      case 'break':
        return <br key={key} />;
      case 'code':
        return <code key={key} className="md-inline-code">{node.text}</code>;
      case 'strong':
        return <strong key={key}>{renderInline(node.children, key)}</strong>;
      case 'em':
        return <em key={key}>{renderInline(node.children, key)}</em>;
      case 'del':
        return <del key={key}>{renderInline(node.children, key)}</del>;
      case 'link':
        return node.href ? (
          <a key={key} href={node.href} target="_blank" rel="noreferrer noopener">
            {renderInline(node.children, key)}
          </a>
        ) : (
          <span key={key}>{renderInline(node.children, key)}</span>
        );
      case 'image':
        return node.src ? (
          <img key={key} src={node.src} alt={node.alt} loading="lazy" />
        ) : (
          <span key={key} className="md-image-alt">{node.alt}</span>
        );
      default:
        return null;
    }
  });
}

function renderBlocks(blocks: MarkdownBlock[], prefix: string): ReactNode[] {
  return blocks.map((block, index) => {
    const key = `${prefix}-${index}`;
    switch (block.kind) {
      case 'heading': {
        const Tag = `h${block.depth}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
        return <Tag key={key}>{renderInline(block.children, key)}</Tag>;
      }
      case 'paragraph':
        return <p key={key}>{renderInline(block.children, key)}</p>;
      case 'code':
        return (
          <pre key={key} className="md-code">
            <code data-lang={block.lang || undefined}>{block.text}</code>
          </pre>
        );
      case 'blockquote':
        return <blockquote key={key}>{renderBlocks(block.blocks, key)}</blockquote>;
      case 'list': {
        const ListTag = block.ordered ? 'ol' : 'ul';
        return (
          <ListTag key={key} start={block.ordered && block.start !== 1 ? block.start : undefined}>
            {block.items.map((item, itemIndex) => (
              <li key={`${key}-${itemIndex}`} className={item.task ? 'md-task' : undefined}>
                {item.task && (
                  <input
                    type="checkbox"
                    checked={item.checked}
                    readOnly
                    disabled
                    aria-label={item.checked ? '已完成' : '未完成'}
                  />
                )}
                {renderBlocks(item.blocks, `${key}-${itemIndex}`)}
              </li>
            ))}
          </ListTag>
        );
      }
      case 'table':
        return (
          <div key={key} className="md-table-wrap">
            <table>
              <thead>
                <tr>
                  {block.header.map((cell, cellIndex) => (
                    <th key={`${key}-h-${cellIndex}`} style={{ textAlign: block.align[cellIndex] ?? undefined }}>
                      {renderInline(cell, `${key}-h-${cellIndex}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={`${key}-r-${rowIndex}`}>
                    {row.map((cell, cellIndex) => (
                      <td key={`${key}-r-${rowIndex}-${cellIndex}`} style={{ textAlign: block.align[cellIndex] ?? undefined }}>
                        {renderInline(cell, `${key}-r-${rowIndex}-${cellIndex}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'hr':
        return <hr key={key} />;
      case 'html':
        return <pre key={key} className="md-raw-html">{block.text}</pre>;
      default:
        return null;
    }
  });
}

function MarkdownPreview({ content }: { content: string }) {
  const blocks = useMemo(() => parseMarkdownPreview(content), [content]);

  return (
    <div className="markdown-preview flex-1 min-h-0 overflow-auto bg-background text-foreground" aria-label="Markdown 预览">
      {blocks.length === 0 ? (
        <p className="markdown-preview-empty">暂无内容</p>
      ) : (
        <article className="markdown-preview-body">{renderBlocks(blocks, 'b')}</article>
      )}
    </div>
  );
}

export default MarkdownPreview;
