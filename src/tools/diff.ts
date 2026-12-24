import { diffArrays } from 'diff';

type Line = { n: number; text: string };
export type DiffRow = { left?: Line; right?: Line; changed: boolean };

function lines(text: string) {
  return text ? text.split(/\r\n?|\n/) : [];
}

export function compareLines(before: string, after: string) {
  const changes = diffArrays(lines(before), lines(after), { timeout: 160 });
  if (!changes) return null;
  let a = 0, b = 0, added = 0, removed = 0;
  const rows: DiffRow[] = [];
  for (let i = 0; i < changes.length; i++) {
    const change = changes[i];
    if (!change.added && !change.removed) {
      for (const text of change.value) {
        rows.push({ left: { n: ++a, text }, right: { n: ++b, text }, changed: false });
      }
      continue;
    }
    const deleted = change.removed ? change.value : [];
    const inserted = change.added ? change.value : changes[i + 1]?.added ? changes[++i].value : [];
    added += inserted.length;
    removed += deleted.length;
    for (let j = 0; j < Math.max(deleted.length, inserted.length); j++) {
      rows.push({
        left: j < deleted.length ? { n: ++a, text: deleted[j] } : undefined,
        right: j < inserted.length ? { n: ++b, text: inserted[j] } : undefined,
        changed: true,
      });
    }
  }
  return { rows, added, removed };
}
