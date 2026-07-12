export function createPathMutationCoordinator() {
  const aliases = new Map<string, string>();
  const tails = new Map<string, Promise<void>>();
  const resolve = (path: string): string => {
    let current = path;
    const seen = new Set<string>();
    while (aliases.has(current) && !seen.has(current)) {
      seen.add(current);
      current = aliases.get(current)!;
    }
    return current;
  };
  const lineage = (path: string) => resolve(path);
  const exclusive = async <T>(path: string, operation: () => Promise<T>): Promise<T> => {
    const key = lineage(path);
    const previous = tails.get(key) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((done) => { release = done; });
    const tail = previous.then(() => current);
    tails.set(key, tail);
    await previous;
    try { return await operation(); }
    finally { release(); if (tails.get(key) === tail) tails.delete(key); }
  };
  return {
    write<T>(path: string, content: string, writer: (resolvedPath: string, content: string) => Promise<T>) {
      return exclusive(path, () => writer(resolve(path), content));
    },
    rename(path: string, renamer: (resolvedPath: string) => Promise<string>) {
      return exclusive(path, async () => {
        const oldPath = resolve(path);
        const newPath = await renamer(oldPath);
        aliases.set(path, newPath);
        aliases.set(oldPath, newPath);
        return newPath;
      });
    },
  };
}

export const pathMutationCoordinator = createPathMutationCoordinator();
