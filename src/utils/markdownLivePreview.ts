import {
  EditorView,
  Decoration,
  DecorationSet,
  WidgetType,
} from '@codemirror/view';
import { EditorState, Extension, Range, StateField } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';
import type { SyntaxNode } from '@lezer/common';

/**
 * Typora 式 Markdown「实时预览」（Live Preview）扩展。
 *
 * 核心思想：基于 Lezer Markdown 语法树，用 CodeMirror 6 的 Decoration 在原地
 * 渲染样式并隐藏 Markdown 标记 ——
 *   - 行内样式（**加粗**、*斜体*、`代码` 等）：光标离开该片段后隐藏标记、保留样式。
 *   - 块级样式（###、>、- [x] 等）：光标不在该行时隐藏标记、渲染成对应外观。
 * 光标进入相应范围时会重新显示原始标记，方便编辑，这正是 Typora 的交互方式。
 */

/** 选区是否与 [from, to] 有交集（用于行内元素的「聚焦即揭示」判定）。 */
function selectionOverlaps(state: EditorState, from: number, to: number): boolean {
  for (const r of state.selection.ranges) {
    if (r.from <= to && r.to >= from) return true;
  }
  return false;
}

/** 选区是否落在 [from, to] 所跨越的行上（用于块级元素的「离开行即渲染」判定）。 */
function selectionOnLines(state: EditorState, from: number, to: number): boolean {
  const l1 = state.doc.lineAt(from).number;
  const l2 = state.doc.lineAt(to).number;
  for (const r of state.selection.ranges) {
    const a = state.doc.lineAt(r.from).number;
    const b = state.doc.lineAt(r.to).number;
    if (a <= l2 && b >= l1) return true;
  }
  return false;
}

/** 无序列表项目符号 “•”。 */
class BulletWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const span = document.createElement('span');
    span.className = 'cm-md-bullet';
    span.textContent = '•';
    return span;
  }
}

/** 水平分割线 <hr>。 */
class HrWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const hr = document.createElement('hr');
    hr.className = 'cm-md-hr';
    return hr;
  }
  get estimatedHeight() {
    return 12;
  }
}

/** Click-safe replacement for an opening or closing fenced-code marker. */
class CodeBoundaryWidget extends WidgetType {
  constructor(
    private label: string,
    private targetPos: number,
    private kind: 'language' | 'footer',
  ) {
    super();
  }
  eq(other: CodeBoundaryWidget) {
    return other.label === this.label
      && other.targetPos === this.targetPos
      && other.kind === this.kind;
  }
  toDOM(view: EditorView) {
    const shell = document.createElement('div');
    shell.className = this.kind === 'language'
      ? 'cm-md-code-header-shell'
      : 'cm-md-code-footer-shell';
    const content = document.createElement('div');
    content.className = this.kind === 'language' ? 'cm-md-code-header' : 'cm-md-code-footer';
    content.textContent = this.label || '\u00a0';
    shell.appendChild(content);
    shell.addEventListener('mousedown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      view.dispatch({ selection: { anchor: this.targetPos } });
      view.focus();
    });
    return shell;
  }
  get estimatedHeight() {
    return this.kind === 'language' ? 38 : 20;
  }
}

/** 任务列表复选框，点击可回写源文档 [ ] <-> [x]。 */
class CheckboxWidget extends WidgetType {
  constructor(
    private pos: number,
    private checked: boolean,
  ) {
    super();
  }
  eq(other: CheckboxWidget) {
    return other.checked === this.checked && other.pos === this.pos;
  }
  toDOM(view: EditorView) {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.className = 'cm-md-task-checkbox';
    box.checked = this.checked;
    box.addEventListener('mousedown', (e) => e.preventDefault());
    box.addEventListener('change', () => {
      // TaskMarker 为 "[ ]"/"[x]" 共 3 个字符，状态位于 pos+1。
      const stateChar = this.checked ? ' ' : 'x';
      view.dispatch({
        changes: { from: this.pos + 1, to: this.pos + 2, insert: stateChar },
      });
      view.focus();
    });
    return box;
  }
  ignoreEvent() {
    return true;
  }
}

/** 渲染后的图片。加载失败时回退为其 alt 文本，避免出现破图。 */
class ImageWidget extends WidgetType {
  constructor(
    private url: string,
    private alt: string,
  ) {
    super();
  }
  eq(other: ImageWidget) {
    return other.url === this.url && other.alt === this.alt;
  }
  toDOM() {
    const wrap = document.createElement('span');
    wrap.className = 'cm-md-image';
    const img = document.createElement('img');
    img.src = this.url;
    img.alt = this.alt;
    img.addEventListener('error', () => {
      wrap.textContent = this.alt || this.url;
      wrap.classList.add('cm-md-image-broken');
    });
    wrap.appendChild(img);
    return wrap;
  }
}

interface BuildResult {
  deco: DecorationSet;
  atomic: DecorationSet;
}

/** 遍历可视区域语法树，产出用于渲染的装饰集及需原子跳过的隐藏/替换集。 */
function buildDecorations(state: EditorState): BuildResult {
  const deco: Range<Decoration>[] = [];
  const atomic: Range<Decoration>[] = [];

  // 隐藏一段文本（折叠为零宽），同时登记为原子范围以便光标平滑跨越。
  const hide = (from: number, to: number) => {
    if (from >= to) return;
    const d = Decoration.replace({});
    deco.push(d.range(from, to));
    atomic.push(d.range(from, to));
  };
  // 用小组件替换一段文本。
  const replaceWith = (from: number, to: number, widget: WidgetType) => {
    if (from > to) return;
    const d = Decoration.replace({ widget });
    deco.push(d.range(from, to));
    atomic.push(d.range(from, to));
  };
  // Replace whole source lines, including line breaks, with layout-aware block widgets.
  const replaceBlockWith = (from: number, to: number, widget: WidgetType) => {
    if (from >= to) return;
    const d = Decoration.replace({ widget, block: true });
    deco.push(d.range(from, to));
    atomic.push(d.range(from, to));
  };
  const markText = (from: number, to: number, cls: string) => {
    if (from >= to) return;
    deco.push(Decoration.mark({ class: cls }).range(from, to));
  };
  const markLine = (pos: number, cls: string) => {
    deco.push(Decoration.line({ class: cls }).range(pos));
  };
  const lineDecoForRange = (from: number, to: number, cls: string) => {
    const startLn = state.doc.lineAt(from).number;
    const endLn = state.doc.lineAt(to).number;
    for (let ln = startLn; ln <= endLn; ln++) {
      markLine(state.doc.line(ln).from, cls);
    }
  };

  // 若 pos 之后紧跟一个空格，返回该空格之后的位置（连同标记后的空格一并隐藏）。
  const eatTrailingSpace = (pos: number) => {
    return state.doc.sliceString(pos, pos + 1) === ' ' ? pos + 1 : pos;
  };

  syntaxTree(state).iterate({
      enter: (node) => {
        const name = node.name;
        const nf = node.from;
        const nt = node.to;

        // ---- 标题 ATX（# ~ ######）与 Setext（===/---） ----
        const atx = /^ATXHeading([1-6])$/.exec(name);
        if (atx) {
          markLine(state.doc.lineAt(nf).from, `cm-md-h${atx[1]}`);
          return;
        }
        if (name === 'SetextHeading1' || name === 'SetextHeading2') {
          const level = name.endsWith('1') ? 1 : 2;
          markLine(state.doc.lineAt(nf).from, `cm-md-h${level}`);
          return;
        }

        // ---- 行内样式容器：整体加样式，标记由子节点按需隐藏 ----
        switch (name) {
          case 'StrongEmphasis':
            markText(nf, nt, 'cm-md-bold');
            return;
          case 'Emphasis':
            markText(nf, nt, 'cm-md-italic');
            return;
          case 'Strikethrough':
            markText(nf, nt, 'cm-md-strike');
            return;
          case 'InlineCode':
            markText(nf, nt, 'cm-md-inline-code');
            return;
          case 'Link':
            markText(nf, nt, 'cm-md-link');
            return;
        }

        // ---- 块级容器 ----
        if (name === 'Blockquote') {
          lineDecoForRange(nf, nt, 'cm-md-blockquote');
          return;
        }
        if (name === 'FencedCode') {
          const marks = node.node.getChildren('CodeMark');
          if (marks.length >= 2) {
            const info = node.node.getChild('CodeInfo');
            const language = info
              ? state.doc.sliceString(info.from, info.to).trim().split(/\s+/, 1)[0]
              : '';
            const openingLine = state.doc.lineAt(marks[0].from);
            const closingLine = state.doc.lineAt(marks[marks.length - 1].from);
            const firstCodeLine = state.doc.line(openingLine.number + 1);
            const lastCodeLine = state.doc.line(closingLine.number - 1);
            for (let ln = firstCodeLine.number; ln <= lastCodeLine.number; ln++) {
              markLine(state.doc.line(ln).from, 'cm-md-code-block');
            }
            replaceBlockWith(
              openingLine.from,
              firstCodeLine.from,
              new CodeBoundaryWidget(language || 'text', firstCodeLine.from, 'language'),
            );
            replaceBlockWith(
              lastCodeLine.to,
              closingLine.to,
              new CodeBoundaryWidget('', lastCodeLine.to, 'footer'),
            );
          }
          return false;
        }

        // ---- 标记节点：按聚焦状态隐藏 ----
        const parent: SyntaxNode | null = node.node.parent;

        switch (name) {
          case 'HeaderMark': {
            // ATX 前缀 “#” 或 Setext 下划线；光标不在该行时隐藏。
            if (!selectionOnLines(state, nf, nt)) hide(nf, eatTrailingSpace(nt));
            return;
          }
          case 'QuoteMark': {
            if (!selectionOnLines(state, nf, nt)) hide(nf, eatTrailingSpace(nt));
            return;
          }
          case 'EmphasisMark':
          case 'StrikethroughMark': {
            if (parent && !selectionOverlaps(state, parent.from, parent.to)) hide(nf, nt);
            return;
          }
          case 'CodeMark': {
            // Fenced-code markers are handled by the parent block decoration.
            if (parent && parent.name === 'InlineCode' && !selectionOverlaps(state, parent.from, parent.to)) {
              hide(nf, nt);
            }
            return;
          }
          case 'LinkMark': {
            if (parent && (parent.name === 'Link' || parent.name === 'Image') && !selectionOverlaps(state, parent.from, parent.to)) {
              hide(nf, nt);
            }
            return;
          }
          case 'URL':
          case 'LinkTitle': {
            if (parent && parent.name === 'Link' && !selectionOverlaps(state, parent.from, parent.to)) {
              hide(nf, nt);
            }
            return;
          }
          case 'ListMark': {
            const marker = state.doc.sliceString(nf, nt).trim();
            const isBullet = marker === '-' || marker === '*' || marker === '+';
            if (!isBullet) return; // 有序列表保留数字序号
            // 任务项（- [ ]）不显示项目符号，交由复选框呈现。
            const isTask = !!(parent && parent.getChild('Task'));
            if (selectionOnLines(state, nf, nt)) return; // 聚焦该行时显示原始字符
            if (isTask) {
              hide(nf, eatTrailingSpace(nt));
            } else {
              replaceWith(nf, nt, new BulletWidget());
            }
            return;
          }
          case 'TaskMarker': {
            if (selectionOnLines(state, nf, nt)) return;
            const checked = /[xX]/.test(state.doc.sliceString(nf, nt));
            replaceWith(nf, eatTrailingSpace(nt), new CheckboxWidget(nf, checked));
            return;
          }
          case 'HorizontalRule': {
            if (!selectionOnLines(state, nf, nt)) replaceWith(nf, nt, new HrWidget());
            return;
          }
          case 'Image': {
            if (selectionOnLines(state, nf, nt)) return; // 聚焦时显示原始语法便于编辑
            const raw = state.doc.sliceString(nf, nt);
            const m = /^!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)/.exec(raw);
            if (m) replaceWith(nf, nt, new ImageWidget(m[2], m[1]));
            return;
          }
        }
      },
  });

  return {
    deco: Decoration.set(deco, true),
    atomic: Decoration.set(atomic, true),
  };
}

const livePreviewField = StateField.define<BuildResult>({
  create: (state) => buildDecorations(state),
  update: (_value, transaction) => buildDecorations(transaction.state),
  provide: (field) => [
    EditorView.decorations.from(field, (value) => value.deco),
    EditorView.atomicRanges.of((view) => view.state.field(field).atomic),
  ],
});

/**
 * 返回 Typora 式实时预览扩展。应仅在 Markdown 文档上启用，且需在语言支持
 * （提供语法树）之后加载。
 */
export function markdownLivePreview(): Extension {
  return [livePreviewField];
}
