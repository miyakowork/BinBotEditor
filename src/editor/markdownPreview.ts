import { marked, type Token, type Tokens } from 'marked';

export type MarkdownInline =
  | { kind: 'text'; text: string }
  | { kind: 'break' }
  | { kind: 'code'; text: string }
  | { kind: 'strong' | 'em' | 'del'; children: MarkdownInline[] }
  | { kind: 'link'; href: string | null; children: MarkdownInline[] }
  | { kind: 'image'; src: string | null; alt: string };

export interface MarkdownListItem {
  task: boolean;
  checked: boolean;
  blocks: MarkdownBlock[];
}

export type MarkdownBlock =
  | { kind: 'heading'; depth: number; children: MarkdownInline[] }
  | { kind: 'paragraph'; children: MarkdownInline[] }
  | { kind: 'code'; lang: string; text: string }
  | { kind: 'blockquote'; blocks: MarkdownBlock[] }
  | { kind: 'list'; ordered: boolean; start: number; items: MarkdownListItem[] }
  | { kind: 'table'; align: ('left' | 'center' | 'right' | null)[]; header: MarkdownInline[][]; rows: MarkdownInline[][][] }
  | { kind: 'hr' }
  | { kind: 'html'; text: string };

function sanitizeUrl(href: string | null | undefined, kind: 'link' | 'image'): string | null {
  const value = (href ?? '').trim();
  if (!value) return null;
  if (kind === 'link') {
    if (value.startsWith('#')) return value;
    if (/^(https?:|mailto:)/i.test(value)) return value;
    // 相对路径允许保留；带协议的非白名单链接（如 javascript:）一律拒绝。
    if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) return value;
    return null;
  }
  if (/^https?:/i.test(value)) return value;
  if (/^data:image\/(?:png|jpe?g|gif|webp);/i.test(value)) return value;
  return null;
}

function inlineNodes(tokens: Token[] | undefined, fallback = ''): MarkdownInline[] {
  if (!tokens || tokens.length === 0) {
    return fallback ? [{ kind: 'text', text: fallback }] : [];
  }
  const result: MarkdownInline[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case 'text': {
        const textToken = token as Tokens.Text;
        if (textToken.tokens?.length) {
          result.push(...inlineNodes(textToken.tokens, textToken.text));
        } else {
          result.push({ kind: 'text', text: textToken.text });
        }
        break;
      }
      case 'escape':
        result.push({ kind: 'text', text: (token as Tokens.Escape).text });
        break;
      case 'br':
        result.push({ kind: 'break' });
        break;
      case 'codespan':
        result.push({ kind: 'code', text: (token as Tokens.Codespan).text });
        break;
      case 'strong':
      case 'em':
      case 'del': {
        const nested = token as Tokens.Strong | Tokens.Em | Tokens.Del;
        result.push({ kind: token.type, children: inlineNodes(nested.tokens, nested.text) });
        break;
      }
      case 'link': {
        const link = token as Tokens.Link;
        result.push({
          kind: 'link',
          href: sanitizeUrl(link.href, 'link'),
          children: inlineNodes(link.tokens, link.text),
        });
        break;
      }
      case 'image': {
        const image = token as Tokens.Image;
        result.push({
          kind: 'image',
          src: sanitizeUrl(image.href, 'image'),
          alt: image.text || 'image',
        });
        break;
      }
      case 'html':
        // 原始内联 HTML 按纯文本渲染，避免执行脚本。
        result.push({ kind: 'text', text: (token as Tokens.HTML).text });
        break;
      case 'checkbox':
        // 任务列表复选框由列表项统一渲染。
        break;
      default: {
        const text = (token as { text?: string }).text;
        if (text) result.push({ kind: 'text', text });
      }
    }
  }
  return result;
}

function parseAlign(value: unknown): 'left' | 'center' | 'right' | null {
  return value === 'left' || value === 'center' || value === 'right' ? value : null;
}

function blockNodes(tokens: Token[] | undefined, fallback = ''): MarkdownBlock[] {
  if (!tokens || tokens.length === 0) {
    if (!fallback) return [];
    return [{ kind: 'paragraph', children: [{ kind: 'text', text: fallback }] }];
  }
  const blocks: MarkdownBlock[] = [];
  for (const token of tokens) {
    switch (token.type) {
      case 'space':
      case 'def':
      case 'checkbox':
        break;
      case 'heading': {
        const heading = token as Tokens.Heading;
        blocks.push({
          kind: 'heading',
          depth: Math.min(6, Math.max(1, heading.depth || 1)),
          children: inlineNodes(heading.tokens, heading.text),
        });
        break;
      }
      case 'paragraph': {
        const paragraph = token as Tokens.Paragraph;
        blocks.push({ kind: 'paragraph', children: inlineNodes(paragraph.tokens, paragraph.text) });
        break;
      }
      case 'text': {
        const text = token as Tokens.Text;
        blocks.push({
          kind: 'paragraph',
          children: inlineNodes(text.tokens, text.text),
        });
        break;
      }
      case 'code': {
        const code = token as Tokens.Code;
        blocks.push({ kind: 'code', lang: (code.lang ?? '').trim(), text: code.text });
        break;
      }
      case 'blockquote': {
        const quote = token as Tokens.Blockquote;
        blocks.push({ kind: 'blockquote', blocks: blockNodes(quote.tokens, quote.text) });
        break;
      }
      case 'list': {
        const list = token as Tokens.List;
        blocks.push({
          kind: 'list',
          ordered: Boolean(list.ordered),
          start: typeof list.start === 'number' ? list.start : 1,
          items: (list.items ?? []).map((item) => ({
            task: Boolean(item.task),
            checked: Boolean(item.checked),
            blocks: blockNodes(item.tokens ?? [], item.text ?? ''),
          })),
        });
        break;
      }
      case 'table': {
        const table = token as Tokens.Table;
        blocks.push({
          kind: 'table',
          align: (table.header ?? []).map((cell) => parseAlign(cell.align ?? table.align?.[table.header.indexOf(cell)])),
          header: (table.header ?? []).map((cell) => inlineNodes(cell.tokens, cell.text)),
          rows: (table.rows ?? []).map((row) => row.map((cell) => inlineNodes(cell.tokens, cell.text))),
        });
        break;
      }
      case 'hr':
        blocks.push({ kind: 'hr' });
        break;
      case 'html':
        // 原始 HTML 块按纯文本保留，不注入 DOM。
        blocks.push({ kind: 'html', text: (token as Tokens.HTML).text });
        break;
      default: {
        const fallbackText = (token as { text?: string }).text;
        if (fallbackText) {
          blocks.push({ kind: 'paragraph', children: [{ kind: 'text', text: fallbackText }] });
        }
      }
    }
  }
  return blocks;
}

/** 将 Markdown / GFM 文本解析为安全的预览节点树（不产生可执行 HTML）。 */
export function parseMarkdownPreview(source: string): MarkdownBlock[] {
  if (!source.trim()) return [];
  const tokens = marked.lexer(source, { gfm: true }) as Token[];
  return blockNodes(tokens);
}
