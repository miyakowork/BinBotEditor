export interface MarkdownOutlineItem {
  text: string;
  level: number;
  line: number;
}

interface OpenFence {
  marker: '`' | '~';
  length: number;
}

function openingFence(line: string): OpenFence | null {
  const match = /^ {0,3}(`{3,}|~{3,})/.exec(line);
  if (!match) return null;
  return {
    marker: match[1][0] as '`' | '~',
    length: match[1].length,
  };
}

function closesFence(line: string, fence: OpenFence): boolean {
  const trimmed = line.trim();
  if (trimmed.length < fence.length) return false;
  for (const character of trimmed) {
    if (character !== fence.marker) return false;
  }
  return true;
}

export function parseMarkdownOutline(source: string): MarkdownOutlineItem[] {
  const lines = source.split(/\r?\n/);
  const items: MarkdownOutlineItem[] = [];
  let fence: OpenFence | null = null;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (fence) {
      if (closesFence(line, fence)) fence = null;
      continue;
    }

    const nextFence = openingFence(line);
    if (nextFence) {
      fence = nextFence;
      continue;
    }

    const atx = /^ {0,3}(#{1,6})(?:[ \t]+(.*)|[ \t]*)$/.exec(line);
    if (atx) {
      const text = (atx[2] ?? '').replace(/[ \t]+#+[ \t]*$/, '').trim();
      if (text) items.push({ text, level: atx[1].length, line: index + 1 });
      continue;
    }

    if (index === 0 || !/^ {0,3}(=+|-+)[ \t]*$/.test(line)) continue;
    const previous = lines[index - 1].trim();
    if (!previous) continue;
    items.push({
      text: previous,
      level: line.trimStart().startsWith('=') ? 1 : 2,
      line: index,
    });
  }

  return items;
}
