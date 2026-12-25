import { RangeSetBuilder, type EditorState } from '@codemirror/state';
import { foldedRanges, syntaxTree } from '@codemirror/language';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view';
import { codeFoldTarget } from './foldGutter.ts';

const spaceMark = Decoration.mark({ class: 'cm-ws-space' });

function indentWidth(text: string, tabSize: number) {
  let column = 0;
  for (const ch of text) {
    if (ch === ' ') column++;
    else if (ch === '\t') column += tabSize - column % tabSize;
    else break;
  }
  return column;
}

function buildDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const doc = view.state.doc;
  const tabSize = Math.max(1, view.state.tabSize);
  const seen = new Set<number>();

  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = doc.lineAt(pos);
      if (!seen.has(line.number)) {
        seen.add(line.number);
        const text = line.text;
        const width = indentWidth(text, tabSize);
        if (width > 0) {
          const units = Math.ceil(width / tabSize);
          builder.add(
            line.from,
            line.from,
            Decoration.line({
              attributes: {
                'data-indent-guides': '',
                // 每个缩进层级画一条竖线，覆盖到前导空白宽度为止。
                style: `--cm-guide-width:${units * tabSize};--cm-guide-unit:${tabSize}`,
              },
            }),
          );
        }
        for (let index = 0; index < text.length; index += 1) {
          if (text.charCodeAt(index) === 32) {
            builder.add(line.from + index, line.from + index + 1, spaceMark);
          }
        }
      }
      if (line.to >= to) break;
      pos = line.to + 1;
      if (pos > doc.length) break;
    }
  }
  return builder.finish();
}

class WhitespacePlugin {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = buildDecorations(view);
  }

  update(update: ViewUpdate) {
    if (
      update.docChanged
      || update.viewportChanged
      || update.geometryChanged
      || update.startState.tabSize !== update.state.tabSize
    ) {
      this.decorations = buildDecorations(update.view);
    }
  }
}

function selectedLine(state: EditorState) {
  const { anchor, head } = state.selection.main;
  const line = state.doc.lineAt(head);
  // 整行选择会包含换行符，选区末端可能已在下一行的开头。
  return head > anchor && head === line.from ? state.doc.lineAt(head - 1) : line;
}

/** 只给开闭括号之间的可见行加一条线，折叠区域按一行处理。 */
export function activeIndentGuides(state: EditorState, blocks: readonly { from: number }[]): DecorationSet {
  const target = codeFoldTarget(state, selectedLine(state));
  if (!target || target.folded || target.from === 0 || target.to === state.doc.length) return Decoration.none;

  // 语法解析器也会为未完成的输入提供折叠范围，此时没有可连接的闭括号。
  const pair = state.sliceDoc(target.from - 1, target.from) + state.sliceDoc(target.to, target.to + 1);
  if (pair !== '[]' && pair !== '{}' && pair !== '()') return Decoration.none;

  const first = state.doc.lineAt(target.from);
  const last = state.doc.lineAt(target.to);
  if (last.number <= first.number + 1) return Decoration.none;
  const column = indentWidth(first.text, state.tabSize);
  const guide = Decoration.line({
    attributes: { 'data-active-indent': '', style: `--cm-active-column:${column}` },
  });
  const builder = new RangeSetBuilder<Decoration>();
  for (const { from } of blocks) {
    if (from <= first.to || from >= last.from) continue;
    const { text } = state.doc.lineAt(from);
    // 空行也要连贯，但不穿过缩进不足的正文。
    if (indentWidth(text, state.tabSize) <= column && /\S/.test(text)) continue;
    builder.add(from, from, guide);
  }
  return builder.finish();
}

// 光标移动只刷新当前层的参考线，不重建可见范围内的所有空格标记。
class ActiveIndentPlugin {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = activeIndentGuides(view.state, view.viewportLineBlocks);
  }

  update({ startState, state, view, docChanged, viewportChanged, selectionSet }: ViewUpdate) {
    if (docChanged || viewportChanged || startState.tabSize !== state.tabSize
      || syntaxTree(startState) !== syntaxTree(state)
      || foldedRanges(startState) !== foldedRanges(state)
      || (selectionSet && selectedLine(startState).from !== selectedLine(state).from)) {
      this.decorations = activeIndentGuides(state, view.viewportLineBlocks);
    }
  }
}

export function editorWhitespace() {
  return [
    ViewPlugin.fromClass(WhitespacePlugin, { decorations: plugin => plugin.decorations }),
    ViewPlugin.fromClass(ActiveIndentPlugin, { decorations: plugin => plugin.decorations }),
  ];
}
