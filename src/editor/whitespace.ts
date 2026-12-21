import { RangeSetBuilder } from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from '@codemirror/view';

const spaceMark = Decoration.mark({ class: 'cm-ws-space' });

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
        const leading = text.match(/^[ \t]*/)?.[0] ?? '';
        if (leading.length > 0) {
          let indentColumns = 0;
          for (const ch of leading) {
            indentColumns = ch === '\t'
              ? indentColumns + (tabSize - (indentColumns % tabSize))
              : indentColumns + 1;
          }
          const units = Math.max(1, Math.ceil(indentColumns / tabSize));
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

/** 空白字符以点显示，并为前导缩进绘制层级参考线（仿 IntelliJ Show Whitespaces）。 */
export function editorWhitespace() {
  return ViewPlugin.fromClass(WhitespacePlugin, {
    decorations: (plugin) => plugin.decorations,
  });
}
