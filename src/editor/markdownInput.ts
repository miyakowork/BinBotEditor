import { Prec, Transaction, type Extension } from '@codemirror/state';
import { keymap, type Command } from '@codemirror/view';

export interface CodeFenceCompletion {
  from: number;
  insert: string;
  anchor: number;
}

/** Returns the edit for an unclosed Markdown backtick fence at the cursor. */
export function codeFenceCompletion(document: string, cursor: number): CodeFenceCompletion | null {
  const lineStart = document.lastIndexOf('\n', cursor - 1) + 1;
  const nextLineBreak = document.indexOf('\n', cursor);
  const lineEnd = nextLineBreak === -1 ? document.length : nextLineBreak;
  if (cursor !== lineEnd) return null;

  const opening = /^([ \t]*)(`{3,})([^\s`]*)[ \t]*$/.exec(
    document.slice(lineStart, lineEnd),
  );
  if (!opening) return null;

  const [, indent, fence] = opening;
  const closingFence = new RegExp(`^${fence}{1,}[ \\t]*$`);
  const remainingLines = document.slice(lineEnd + (nextLineBreak === -1 ? 0 : 1)).split('\n');
  if (
    remainingLines.some((line) =>
      line.startsWith(indent) && closingFence.test(line.slice(indent.length)),
    )
  ) {
    return null;
  }

  const insert = `\n${indent}\n${indent}${fence}`;
  return {
    from: cursor,
    insert,
    anchor: cursor + 1 + indent.length,
  };
}

const completeCodeFence: Command = (view) => {
  const selection = view.state.selection;
  if (selection.ranges.length !== 1 || !selection.main.empty) return false;

  const completion = codeFenceCompletion(view.state.doc.toString(), selection.main.head);
  if (!completion) return false;

  view.dispatch({
    changes: { from: completion.from, insert: completion.insert },
    selection: { anchor: completion.anchor },
    annotations: Transaction.userEvent.of('input'),
    scrollIntoView: true,
  });
  return true;
};

export function markdownInput(): Extension {
  return Prec.high(keymap.of([{ key: 'Enter', run: completeCodeFence }]));
}
