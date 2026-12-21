import { RangeSetBuilder } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view';

const selectedMark = Decoration.mark({ class: 'cm-selected-text' });

/**
 * 按每行实际选中的文本范围绘制选区高亮：
 * 不复用 CodeMirror selectionLayer 的整行通栏矩形，空白行与行尾不再整行涂蓝。
 */
function buildSelection(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const doc = view.state.doc;
  const ranges = [...view.state.selection.ranges]
    .filter((range) => !range.empty)
    .sort((a, b) => a.from - b.from);
  if (ranges.length === 0) return builder.finish();

  for (const { from, to } of view.visibleRanges) {
    for (const selection of ranges) {
      const start = Math.max(selection.from, from);
      const end = Math.min(selection.to, to);
      if (start >= end) continue;
      let pos = start;
      while (pos < end) {
        const line = doc.lineAt(pos);
        const segmentEnd = Math.min(line.to, end);
        if (segmentEnd > pos) {
          builder.add(pos, segmentEnd, selectedMark);
        }
        if (line.to >= end) break;
        pos = line.to + 1;
      }
    }
  }
  return builder.finish();
}

class SelectionHighlightPlugin {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = buildSelection(view);
  }

  update(update: ViewUpdate) {
    if (update.selectionSet || update.docChanged || update.viewportChanged) {
      this.decorations = buildSelection(update.view);
    }
  }
}

export function editorSelectionHighlight() {
  return ViewPlugin.fromClass(SelectionHighlightPlugin, {
    decorations: (plugin) => plugin.decorations,
  });
}
