import type { EditorState, Extension } from '@codemirror/state';
import { ViewPlugin, type EditorView, type ViewUpdate } from '@codemirror/view';
import {
  foldable, foldedRanges, foldEffect, foldGutter, foldNodeProp, foldService, syntaxTree, unfoldEffect,
} from '@codemirror/language';

type Range = { from: number; to: number };
type FoldTarget = Range & { folded: boolean };

function foldedAt(state: EditorState, line: Range): Range | null {
  // A folded line can also contain other, previously folded ranges. Unfold the visible one.
  const hidden = foldedRanges(state).iter(line.from);
  return hidden.value && hidden.from <= line.to ? { from: hidden.from, to: hidden.to } : null;
}

// Markdown sections span sibling nodes. Index their native folds once per parse
// instead of scanning back through the document on every mouse movement.
const sections = new WeakMap<ReturnType<typeof syntaxTree>, Range[]>();

function sectionAt(state: EditorState, pos: number): Range | null {
  if (!state.facet(foldService).length) return null;
  const tree = syntaxTree(state);
  let ranges = sections.get(tree);
  if (!ranges) {
    const headings: Range[] = [];
    tree.iterate({
      enter(node) {
        if (!/^(ATX|Setext)Heading\d$/.test(node.name)) return;
        const line = state.doc.lineAt(node.from);
        const range = foldable(state, line.from, line.to);
        if (range) headings.push(range);
      },
    });
    ranges = headings;
    sections.set(tree, ranges);
  }
  for (let i = ranges.length - 1; i >= 0; i--) {
    if (ranges[i].from < pos && ranges[i].to >= pos) return ranges[i];
  }
  return null;
}

/** Shared by the gutter and active indent guide. Avoid indexing Markdown sections on cursor moves. */
export function codeFoldTarget(state: EditorState, line: Range): FoldTarget | null {
  const hidden = foldedAt(state, line);
  if (hidden) return { ...hidden, folded: true };
  const direct = foldable(state, line.from, line.to);
  if (direct) return { ...direct, folded: false };

  // Walk outwards, not backwards through every line of a potentially large source file.
  // Confirm each candidate against its opening line: several nodes can start on that line.
  const stack = syntaxTree(state).resolveStack(line.from, -1);
  for (let entry: typeof stack | null = stack; entry; entry = entry.next) {
    const node = entry.node;
    const candidate = node.type.prop(foldNodeProp)?.(node, state);
    if (!candidate || candidate.from >= line.from || candidate.to < line.from) continue;
    const start = state.doc.lineAt(candidate.from);
    const range = foldable(state, start.from, start.to);
    if (range && range.to >= line.from) return { ...range, folded: false };
  }

  return null;
}

export function foldTarget(state: EditorState, line: Range): FoldTarget | null {
  const code = codeFoldTarget(state, line);
  if (code) return code;
  const section = sectionAt(state, line.from);
  return section && { ...section, folded: false };
}

function targetAt(view: EditorView, clientY: number) {
  const y = clientY - view.documentTop;
  let line = view.lineBlockAtHeight(y);
  // At an exact row boundary CodeMirror may return the preceding line.
  if (y === line.bottom && line.to < view.state.doc.length) line = view.lineBlockAt(line.to + 1);
  // CodeMirror clamps positions in the padding and below the document to the nearest line.
  return y < line.top || y >= line.bottom ? null : foldTarget(view.state, line);
}

function highlight(view: EditorView, clientY: number) {
  const target = targetAt(view, clientY);
  if (!target) return null;
  const first = view.lineBlockAt(target.from);
  const last = view.lineBlockAt(target.to);
  const top = (first.top + view.documentPadding.top) / view.scaleY;
  const height = (last.bottom - first.top) / view.scaleY;
  // A shared line such as "} else {" already has its own actionable arrow.
  const showEnd = first.from !== last.from && !foldable(view.state, last.from, last.to)
    && !foldedAt(view.state, last);
  return { top, height, showEnd };
}

class FoldHover {
  gutter: HTMLElement | null = null;
  clientY = 0;

  clear() {
    if (this.gutter) delete this.gutter.dataset.foldHover;
    this.gutter = null;
  }

  measure(view: EditorView) {
    const gutter = this.gutter;
    if (!gutter) return;
    view.requestMeasure({
      key: this,
      read: () => this.gutter === gutter ? highlight(view, this.clientY) : null,
      write: band => {
        if (this.gutter !== gutter) return;
        if (!band) {
          delete gutter.dataset.foldHover;
          return;
        }
        gutter.style.setProperty('--fold-top', band.top + 'px');
        gutter.style.setProperty('--fold-height', band.height + 'px');
        gutter.dataset.foldHover = band.showEnd ? 'range' : 'line';
      },
    });
  }

  update(update: ViewUpdate) {
    if (update.geometryChanged || update.viewportChanged ||
        foldedRanges(update.state) !== foldedRanges(update.startState) ||
        syntaxTree(update.state) !== syntaxTree(update.startState)) this.measure(update.view);
  }

  destroy() { this.clear(); }
}

const hover = ViewPlugin.fromClass(FoldHover, {
  eventObservers: { scroll(_event, view) { this.measure(view); } },
});

export function editorFoldGutter(): Extension {
  return [hover, foldGutter({
    markerDOM(open) {
      const arrow = document.createElement('span');
      arrow.className = open ? 'cm-foldOpen' : 'cm-foldClosed';
      arrow.title = open ? '折叠' : '展开';
      return arrow;
    },
    domEventHandlers: {
      mousemove(view, _line, event) {
        const plugin = view.plugin(hover);
        const y = (event as MouseEvent).clientY;
        if (plugin && (plugin.gutter !== event.currentTarget || plugin.clientY !== y)) {
          plugin.gutter = event.currentTarget as HTMLElement;
          plugin.clientY = y;
          plugin.measure(view);
        }
        return false;
      },
      mouseleave(view) {
        view.plugin(hover)?.clear();
        return false;
      },
      click(view, _line, event) {
        const mouse = event as MouseEvent;
        if (mouse.button !== 0 || mouse.ctrlKey) return true;
        const target = targetAt(view, mouse.clientY);
        if (target) {
          const { from, to, folded } = target;
          view.dispatch({ effects: (folded ? unfoldEffect : foldEffect).of({ from, to }) });
        }
        return true;
      },
    },
  })];
}
