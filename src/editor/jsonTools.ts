function isExpandableJson(value: unknown): value is Record<string, unknown> | unknown[] {
  return value !== null && typeof value === 'object';
}

function expandJsonStrings(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(expandJsonStrings);

  if (isExpandableJson(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, expandJsonStrings(child)]),
    );
  }

  if (typeof value !== 'string') return value;

  try {
    const parsed: unknown = JSON.parse(value);
    return isExpandableJson(parsed) ? expandJsonStrings(parsed) : value;
  } catch {
    return value;
  }
}

export function isStrictJsonFile(path: string | null, name: string): boolean {
  return path !== null && name.toLowerCase().endsWith('.json');
}

export function shouldShowJsonTools(
  path: string | null,
  name: string,
  language: string | undefined,
): boolean {
  return isStrictJsonFile(path, name) || (path === null && language === 'json');
}

export function deepParseJson(source: string): string {
  return JSON.stringify(expandJsonStrings(JSON.parse(source)), null, 2);
}

export function escapeJsonContent(source: string): string {
  return JSON.stringify(source).slice(1, -1);
}

export function unescapeJsonContent(source: string): string {
  return JSON.parse(`"${source}"`) as string;
}

export function compactJson(source: string): string {
  return JSON.stringify(JSON.parse(source));
}
